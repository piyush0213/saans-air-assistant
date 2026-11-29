# Saans: urban air quality assistant

**Saans** (Hindi for "breath") helps families and communities cope with winter smog. It combines local
air-quality estimates with a household's real day, then uses Google Gemini to create practical advice and explain
the impact of each choice.

Built for **PromptWars Virtual, Challenge 6**, with the help of AI coding tools.

## How it meets the challenge

| Challenge requirement | In Saans | Code |
| --- | --- | --- |
| GenAI-powered assistant | Gemini creates a 24-hour plan and answers follow-up questions | `src/services/assistant.js`, `src/services/gemini.js` |
| Help in severe smog | Current pollutants, an estimated AQI and the daytime hour with the lowest forecast PM2.5 | `shared/` |
| Low-emission daily routines | A timed routine built around the user's own day | `planSchema.routine` |
| Indoor air quality hacks | Tips that suit the home, cooking fuel, purifier and budget | `planSchema.indoorHacks` |
| Sustainable alternatives | Replacements for current habits | `planSchema.alternatives` |
| Tailored to location | Place search, with local readings used for every plan and answer | `shared/open-meteo.js` |
| Tailored to lifestyle | Household needs, travel, home, cooking, budget and routine, in English, Hindi or Punjabi | `profileSchema` |
| Direct impact of choices | Every action has a required impact, and the app calculates commute emissions | `planSchema`, `src/domain/impact.js` |

## How it works

```mermaid
flowchart LR
  B[Browser] <-->|places and air estimates, cached| O[Open-Meteo]
  B -->|readings, place name and daily routine| S[Express server]
  S -->|checked data, calculated AQI and commute| G[Google Gemini]
  G -->|structured JSON| V[Zod check]
  V -->|valid advice only| B
```

1. The browser gets readings straight from Open-Meteo. Render's shared address had reached Open-Meteo's request
   limit, and this design also keeps map coordinates away from the Saans server.
2. The server accepts only plausible readings, then calculates the AQI estimate and commute emissions with normal
   code. It can't prove where readings came from, but altered ones affect only that visitor's own advice.
3. Gemini must return JSON that matches a Zod schema. The server checks it again before showing it.
4. If the first Gemini model is unavailable, or returns an invalid answer or the wrong script, the server tries the second one.

### Prompt design

- Fixed rules go in Gemini's system instruction. Visitor text is sent separately as JSON data and is never added
  to those rules. This reduces prompt-injection risk but can't remove it.
- Gemini is told to use only the supplied readings and calculated emission savings, and not to invent numbers.
- Safety rules cover ventilation for fuel-burning appliances, sealed homes, health claims and urgent symptoms.

## Run it locally

You need Node.js 22 or later and a [Gemini API key](https://aistudio.google.com/apikey). Open-Meteo doesn't need
a key.

```bash
npm ci
cp .env.example .env   # then add GEMINI_API_KEY
npm run dev            # http://localhost:3000
```

| Setting | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Used only on the server |
| `GEMINI_MODELS` | No | Comma-separated models, tried in order |
| `PORT` | No | Defaults to 3000 |

`render.yaml` contains the Render setup. Add the key in Render, never in the repository.

## Testing

```bash
npm run check          # lint and tests
npm run test:coverage  # tests with a coverage report
```

The tests use Node's built-in test runner and fake services, so they need no key or network. They cover AQI
boundaries, missing and outdated data, caching, AI output checks, the backup model, invalid input, implausible readings, safe errors,
rate limits, security headers and form labels. GitHub Actions runs `npm run check` on every push and pull request.
The browser code has no automated tests.

## Security and privacy

- The Gemini key stays on the server and is sent in a header, not a URL.
- Strict schemas reject unknown or invalid fields. Request bodies are limited to 8 KB.
- Helmet sets a strict Content Security Policy. AI and place text is shown as plain text, never HTML.
- AI requests have a limit for each visitor and a daily limit for the whole app. The counters reset when the server restarts.
- Visitors see safe error messages. The app's error logs don't include request bodies.
- Saans has no accounts, database or analytics. It doesn't save answers, but sends them to Google Gemini to create
  advice. Place searches and approximate coordinates go to Open-Meteo. The form asks users not to include names or contact details.

## Efficiency

- Place searches are cached for 24 hours and air data for 15 minutes. Both caches have a size limit.
- Identical requests that arrive together share one lookup, and failed lookups aren't kept.
- The faster Gemini model is tried first. Outside requests have time limits, and Open-Meteo
  requests are retried once after a lost connection, but not after a rate limit.
- The browser code uses no framework or build step, and the server compresses responses.

## Accessibility

- Semantic headings, a skip link, labelled fields, grouped checkboxes and visible keyboard focus.
- Status messages are announced to screen readers. Focus moves to the first form error or the new plan.
- Hindi and Punjabi advice is marked with its language for screen readers.
- AQI levels use text as well as colour. The layout adapts to small screens and buttons are at least 44 px high.

## Assumptions and limits

- Air data comes from the CAMS model through Open-Meteo, so it can differ from nearby sensors.
- The AQI is an **estimate, not an official reading**. It applies India's CPCB breakpoints to 24-hour PM2.5 and
  PM10 averages only. Values above the last breakpoint are capped at 500.
- The "lowest" hour is only better than the others and may still be unhealthy.
- Commute factors are rounded example values for each passenger, not India-specific data. Comparisons assume the same
  distance and don't check whether a bus or metro route exists.
- AI can make mistakes. Saans gives general guidance, not medical advice.
- On Render's free plan, the first visit after a quiet period can be slow.

## Project structure

```text
public/          Accessible browser interface
src/app.js       Routes, security, rate limits and error handling
src/schemas.js   Input and AI output rules
src/domain/      Commute calculations
src/services/    Gemini and the assistant
shared/          Open-Meteo, AQI, lowest-PM2.5 hour, cache, HTTP and error helpers
test/            Unit and API tests
```

## Licence

[MIT](LICENSE). Air data: [Open-Meteo](https://open-meteo.com/), based on CAMS.
