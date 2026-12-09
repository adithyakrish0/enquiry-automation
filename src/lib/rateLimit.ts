const buckets = new Map<string, { count: number; reset: number }>();
let lastPrune = 0;

export interface RateLimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  reset: number;
  retryAfter: number;
}

function prune(now: number) {
  if (now - lastPrune < 60_000 && buckets.size < 5_000) return;
  lastPrune = now;
  for (const [key, bucket] of buckets) {
    if (bucket.reset <= now) buckets.delete(key);
  }
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  prune(now);
  const b = buckets.get(key);
  if (!b || b.reset <= now) {
    const reset = now + windowMs;
    buckets.set(key, { count: 1, reset });
    return { ok: true, limit, remaining: limit - 1, reset, retryAfter: 0 };
  }
  if (b.count >= limit) {
    return { ok: false, limit, remaining: 0, reset: b.reset, retryAfter: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
  }
  b.count++;
  return { ok: true, limit, remaining: limit - b.count, reset: b.reset, retryAfter: 0 };
}

export function clientKey(req: Request, sessionId: string): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  return `${ip}:${sessionId}`;
}

/** Test helper: clears all buckets. */
export function resetRateLimits() {
  buckets.clear();
  lastPrune = 0;
}
