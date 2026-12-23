import type { Request } from 'express'

export interface RateLimit {
  max: number
  windowMs: number
}

/** Fixed-window counter per key. `take` returns false once a key has used up its window. */
export function createRateLimiter({ max, windowMs }: RateLimit) {
  const windows = new Map<string, { start: number; count: number }>()
  return {
    take(key: string, now: number): boolean {
      const current = windows.get(key)
      if (!current || now - current.start >= windowMs) {
        // Drop finished windows now and then so the map cannot grow without bound.
        if (windows.size > 5000) for (const [k, w] of windows) if (now - w.start >= windowMs) windows.delete(k)
        windows.set(key, { start: now, count: 1 })
        return true
      }
      current.count += 1
      return current.count <= max
    },
  }
}

/**
 * Behind a reverse proxy (Caddy in the deploy) the last X-Forwarded-For entry is the one the proxy added, so it
 * is the guest's address. Without a proxy (dev, tests) the socket address is used.
 */
export function clientKey(req: Request): string {
  const forwarded = req.header('x-forwarded-for')?.split(',').pop()?.trim()
  return forwarded || req.socket.remoteAddress || 'unknown'
}
