/**
 * Lightweight per-user sliding-window rate limiter for Sarvam API routes.
 * Safe for single-node / serverless warm instances with zero extra dependencies.
 */

interface Bucket {
  timestamps: number[]
}

const buckets = new Map<string, Bucket>()

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now()
  const cutoff = now - windowMs
  const existing = buckets.get(key)
  const timestamps = (existing?.timestamps ?? []).filter((t) => t > cutoff)

  if (timestamps.length >= limit) {
    const oldest = timestamps[0]
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
    buckets.set(key, { timestamps })
    return { allowed: false, remaining: 0, retryAfterSeconds }
  }

  timestamps.push(now)
  buckets.set(key, { timestamps })

  // Periodic cleanup to prevent unbounded growth
  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      if (v.timestamps.every((t) => t <= cutoff)) buckets.delete(k)
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - timestamps.length),
    retryAfterSeconds: 0,
  }
}
