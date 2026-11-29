import { fileURLToPath } from 'node:url';
import compression from 'compression';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { ZodError } from 'zod';
import { AppError } from '../shared/errors.js';
import { askRequestSchema, planRequestSchema } from './schemas.js';
import { createAssistant } from './services/assistant.js';
import { createGemini } from './services/gemini.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));
const SHARED_DIR = fileURLToPath(new URL('../shared', import.meta.url));
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const CONTENT_SECURITY_POLICY = {
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'"],
    connectSrc: ["'self'", 'https://geocoding-api.open-meteo.com', 'https://air-quality-api.open-meteo.com'],
    imgSrc: ["'self'", 'data:'],
    fontSrc: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
  },
};

const createLimiter = (windowMs, limit, options = {}) => rateLimit({
  windowMs,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait and try again.' } },
  ...options,
});

function sendError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

// Express recognises an error handler by its four parameters.
function handleError(error, _req, res, _next) {
  if (error instanceof ZodError) {
    const [issue] = error.issues;
    const field = issue.path.join('.');
    return sendError(res, 400, 'INVALID_INPUT', field ? `${field}: ${issue.message}` : issue.message);
  }
  if (error instanceof AppError) {
    // Log the cause but never the request, which can contain household details.
    if (error.status >= 500) console.error(error.code, error.cause?.message ?? '');
    return sendError(res, error.status, error.code, error.message);
  }
  if (error.status >= 400 && error.status < 500) {
    return sendError(res, error.status, 'BAD_REQUEST', 'The request could not be read.');
  }
  console.error('Unexpected error:', error.message);
  return sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
}

/** Build the web app. Tests pass a fake AI service, so they never use the network. */
export function createApp({ config, generate, limits = {} }) {
  const ai = generate ?? createGemini({ apiKey: config.geminiApiKey, models: config.geminiModels });
  const assistant = createAssistant({ generate: ai });
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: { useDefaults: false, ...CONTENT_SECURITY_POLICY } }));
  app.use(compression());
  app.get('/healthz', (_req, res) => res.json({ status: 'ok' }));
  // Browsers check for changes each time (with ETags), so a release never mixes old and new files.
  app.use(express.static(PUBLIC_DIR));
  app.use('/shared', express.static(SHARED_DIR));

  app.use('/api', createLimiter(MINUTE, limits.apiPerMinute ?? 60), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  // Protect the AI quota: a limit for each visitor, then one daily limit for everyone.
  const protectAi = [
    createLimiter(10 * MINUTE, limits.aiPerVisitor ?? 12),
    createLimiter(DAY, limits.aiPerDay ?? 400, { keyGenerator: () => 'all-visitors' }),
    express.json({ limit: '8kb' }),
  ];
  app.post('/api/plan', protectAi, async (req, res) => {
    res.json(await assistant.createPlan(planRequestSchema.parse(req.body)));
  });
  app.post('/api/ask', protectAi, async (req, res) => {
    res.json(await assistant.answerQuestion(askRequestSchema.parse(req.body)));
  });

  app.use((_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'Page not found.')));
  app.use(handleError);
  return app;
}
