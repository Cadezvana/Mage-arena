/** Lightweight per-connection traffic budget. This limits flooding, not cheating. */
export function takeFrame(bucket, now, { burst = 480, refill = 240 } = {}) {
  if (!Number.isFinite(now)) return false;
  if (!Number.isFinite(bucket.time)) { bucket.time = now; bucket.tokens = burst; }
  const elapsed = Math.max(0, now - bucket.time);
  bucket.tokens = Math.min(burst, bucket.tokens + elapsed * refill);
  bucket.time = Math.max(bucket.time, now);
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}
