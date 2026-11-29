import { z } from 'zod';
import { AppError } from '../../shared/errors.js';
import { fetchJson } from '../../shared/http.js';

const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 20_000;

/**
 * Create a Gemini client that returns only JSON which passes the given schema.
 * If a model is unavailable or its output is invalid, the next one is tried.
 */
export function createGemini({ apiKey, models, fetchImpl = fetch }) {
  return async function generate({ system, input, schema }) {
    if (!apiKey) {
      throw new AppError(503, 'AI_NOT_CONFIGURED', 'The AI assistant is not configured yet.');
    }

    const responseJsonSchema = z.toJSONSchema(schema);
    delete responseJsonSchema.$schema;
    const request = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        responseJsonSchema,
        maxOutputTokens: 8192,
      },
    });

    let lastError;
    for (const model of models) {
      try {
        return await callModel(model, request, schema);
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  };

  async function callModel(model, body, schema) {
    const data = await fetchJson(`${BASE_URL}/${encodeURIComponent(model)}:generateContent`, {
      fetchImpl,
      service: 'The AI assistant',
      timeoutMs: TIMEOUT_MS,
      method: 'POST',
      // The key goes in a header, so it cannot leak through a logged URL.
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body,
    });

    const output = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((part) => !part.thought)
      .map((part) => part.text ?? '')
      .join('');
    try {
      return schema.parse(JSON.parse(output));
    } catch (cause) {
      throw new AppError(502, 'AI_INVALID', 'The AI answer was incomplete. Please try again.', { cause });
    }
  }
}
