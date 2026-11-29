/** Small in-memory cache with expiry, a size limit and shared in-flight requests. */
export class TtlCache {
  #entries = new Map();

  constructor({ ttlMs, maxEntries = 200, now = Date.now }) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.now = now;
  }

  /** Return a cached value, or load it once even when several callers ask together. */
  getOrLoad(key, load) {
    const hit = this.#entries.get(key);
    if (hit && hit.expiresAt > this.now()) return hit.promise;

    const promise = Promise.resolve().then(load);
    this.#entries.delete(key);
    this.#entries.set(key, { promise, expiresAt: this.now() + this.ttlMs });
    if (this.#entries.size > this.maxEntries) {
      this.#entries.delete(this.#entries.keys().next().value);
    }
    // A failed lookup must not be served to the next visitor.
    promise.catch(() => {
      if (this.#entries.get(key)?.promise === promise) this.#entries.delete(key);
    });
    return promise;
  }
}
