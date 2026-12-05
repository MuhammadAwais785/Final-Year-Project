/**
 * Bounded in-memory rate-limit store with oldest-key LRU eviction and pluggable store adapter.
 */
class MemoryRateLimitStore {
  constructor(maxEntries = 10000) {
    this.maxEntries = maxEntries;
    this.hits = new Map();
  }

  pruneExpired(now, windowMs) {
    for (const [key, timestamps] of this.hits.entries()) {
      const fresh = timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) this.hits.delete(key);
      else this.hits.set(key, fresh);
    }
  }

  evictOverflow() {
    while (this.hits.size >= this.maxEntries) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey === undefined) break;
      this.hits.delete(oldestKey);
    }
  }

  get(key) {
    return this.hits.get(key) || [];
  }

  set(key, timestamps, windowMs) {
    const now = Date.now();
    if (this.hits.size > Math.floor(this.maxEntries * 0.5)) {
      this.pruneExpired(now, windowMs);
    }
    if (!this.hits.has(key) && this.hits.size >= this.maxEntries) {
      this.evictOverflow();
    }
    // Re-insert so recently touched keys move to the tail of insertion order.
    this.hits.delete(key);
    this.hits.set(key, timestamps);
  }

  clear() {
    this.hits.clear();
  }
}

/**
 * Lightweight sliding-window rate limiter with bounded memory and optional external store.
 */
function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 30,
  maxEntries = 10000,
  store,
  message = 'Too many requests, please try again later',
  keyGenerator
} = {}) {
  const backingStore = store || new MemoryRateLimitStore(maxEntries);

  async function middleware(req, res, next) {
    const now = Date.now();
    const key = keyGenerator
      ? String(keyGenerator(req) || 'unknown')
      : (req.ip || req.socket?.remoteAddress || 'unknown');
    const existing = await backingStore.get(key);
    const recent = (Array.isArray(existing) ? existing : []).filter((t) => now - t < windowMs);

    res.setHeader('X-RateLimit-Limit', String(max));

    if (recent.length >= max) {
      await backingStore.set(key, recent, windowMs);
      const oldest = recent[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ message });
    }

    recent.push(now);
    await backingStore.set(key, recent, windowMs);
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - recent.length)));
    return next();
  }

  middleware.reset = () => backingStore.clear();
  return middleware;
}

module.exports = { createRateLimiter, MemoryRateLimitStore };
