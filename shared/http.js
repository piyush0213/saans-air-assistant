import { AppError } from './errors.js';

/** Fetch JSON with a timeout, with error messages that are safe to show. */
export async function fetchJson(url, { fetchImpl = fetch, timeoutMs = 8000, service, ...init }) {
  let response;
  try {
    response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (cause) {
    throw new AppError(503, 'UPSTREAM_UNAVAILABLE', `${service} is not responding. Please try again.`, { cause });
  }
  if (!response.ok) {
    throw new AppError(503, 'UPSTREAM_ERROR', `${service} is busy or unavailable. Please try again shortly.`, {
      cause: new Error(`${service} returned HTTP ${response.status}`),
    });
  }
  try {
    return await response.json();
  } catch (cause) {
    throw new AppError(502, 'UPSTREAM_INVALID', `${service} returned an unreadable response.`, { cause });
  }
}
