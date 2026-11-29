// The fast model comes first. The second is used only when the first is unavailable.
const DEFAULT_MODELS = 'gemini-flash-lite-latest,gemini-flash-latest';

/** Read runtime settings once, so the rest of the code never touches process.env. */
export function loadConfig(env = process.env) {
  return Object.freeze({
    port: Number(env.PORT) || 3000,
    geminiApiKey: env.GEMINI_API_KEY?.trim() ?? '',
    geminiModels: (env.GEMINI_MODELS?.trim() || DEFAULT_MODELS).split(',').map((model) => model.trim()),
  });
}
