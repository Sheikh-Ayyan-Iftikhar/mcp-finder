/**
 * Minimal fixed-window rate limiter. In-memory, so it is per server instance (serverless
 * instances do not share it). Good enough to blunt abuse of cheap endpoints; use a shared
 * store (e.g. Upstash/Redis) before relying on it for hard limits. Documented in docs/.
 */
export function createRateLimiter(limit: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return function check(key: string): boolean {
    const t = now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= t) {
      hits.set(key, { count: 1, resetAt: t + windowMs });
      return true;
    }
    entry.count++;
    return entry.count <= limit;
  };
}
