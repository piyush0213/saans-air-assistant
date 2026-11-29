import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { AppError } from '../src/lib/errors.js';
import { plan, profile, readings, request } from './fixtures.js';

const air = {
  searchPlaces: async () => [{ label: 'Delhi, India', lat: 28.6, lon: 77.2 }],
  getAir: async () => readings,
};

/** Start the real app on a free port with fake services, and stop it after the test. */
async function start(t, options = {}) {
  const app = createApp({ config: loadConfig({}), air, generate: async () => plan, ...options });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

const post = (url, body) => fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

describe('page', () => {
  it('has security headers', async (t) => {
    const response = await fetch(await start(t));
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal(response.headers.get('x-powered-by'), null);
  });

  it('has a language, a skip link, live status messages and a label for every field', async (t) => {
    const html = await (await fetch(await start(t))).text();
    assert.match(html, /<html lang="en">/);
    assert.match(html, /class="skip-link" href="#main"/);
    assert.equal(html.match(/role="status"/g).length, 3);
    const fieldIds = [...html.matchAll(/<(?:input|select|textarea) id="([^"]+)"/g)].map(([, id]) => id);
    assert.ok(fieldIds.length >= 9);
    for (const id of fieldIds) assert.ok(html.includes(`for="${id}"`), `${id} needs a label`);
  });
});

describe('API', () => {
  it('reports health', async (t) => {
    const response = await fetch(`${await start(t)}/healthz`);
    assert.deepEqual(await response.json(), { status: 'ok' });
  });

  it('returns places and air data without browser caching', async (t) => {
    const url = await start(t);
    const places = await fetch(`${url}/api/places?q=Delhi`);
    assert.equal(places.headers.get('cache-control'), 'no-store');
    assert.equal((await places.json()).places.length, 1);
    const airResponse = await fetch(`${url}/api/air?lat=28&lon=77`);
    assert.equal((await airResponse.json()).aqi.value, 320);
  });

  it('creates a plan', async (t) => {
    const response = await post(`${await start(t)}/api/plan`, request);
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).plan, plan);
  });

  it('answers a question', async (t) => {
    const url = await start(t, { generate: async () => ({ answer: 'Stay in.', impact: 'Less exposure.' }) });
    const response = await post(`${url}/api/ask`, { ...request, question: 'Can I run outside?' });
    assert.equal((await response.json()).answer, 'Stay in.');
  });

  it('rejects invalid queries', async (t) => {
    const url = await start(t);
    assert.equal((await fetch(`${url}/api/places?q=x`)).status, 400);
    assert.equal((await fetch(`${url}/api/air?lat=100&lon=0`)).status, 400);
  });

  it('explains invalid input and rejects readings sent by the browser', async (t) => {
    const url = await start(t);
    const short = await post(`${url}/api/plan`, { ...request, profile: { ...profile, routine: 'short' } });
    assert.equal(short.status, 400);
    assert.match((await short.json()).error.message, /10 characters/);
    assert.equal((await post(`${url}/api/plan`, { ...request, readings })).status, 400);
    assert.equal((await post(`${url}/api/ask`, { ...request, question: '' })).status, 400);
  });

  it('rejects broken and oversized JSON', async (t) => {
    const url = await start(t);
    assert.equal((await post(`${url}/api/plan`, '{')).status, 400);
    assert.equal((await post(`${url}/api/plan`, { text: 'x'.repeat(9000) })).status, 413);
  });

  it('returns a JSON 404', async (t) => {
    const response = await fetch(`${await start(t)}/api/missing`);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, 'NOT_FOUND');
  });
});

describe('failures and limits', () => {
  it('shows safe errors', async (t) => {
    t.mock.method(console, 'error', () => {});
    const url = await start(t, { generate: async () => { throw new AppError(503, 'AI_BUSY', 'AI is busy.'); } });
    const response = await post(`${url}/api/plan`, request);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.message, 'AI is busy.');
  });

  it('hides unexpected errors', async (t) => {
    t.mock.method(console, 'error', () => {});
    const url = await start(t, { generate: async () => { throw new Error('private detail'); } });
    const response = await post(`${url}/api/plan`, request);
    assert.equal(response.status, 500);
    assert.ok(!(await response.text()).includes('private detail'));
  });

  for (const limits of [{ aiPerVisitor: 1 }, { aiPerDay: 1 }]) {
    it(`limits AI use with ${Object.keys(limits)[0]}`, async (t) => {
      const url = await start(t, { limits });
      assert.equal((await post(`${url}/api/plan`, request)).status, 200);
      assert.equal((await post(`${url}/api/plan`, request)).status, 429);
    });
  }
});
