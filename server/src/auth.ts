import { randomBytes } from 'node:crypto'
import type { AdminAuthResponse, AdminToken } from '../../shared/protocol'

const MAX_FAILURES = 5
const LOCK_MS = 60_000

export interface AdminAuth {
  login(password: string, now: number): AdminAuthResponse
  verify(token: unknown): token is AdminToken
}

/** One shared admin password. Tokens live in memory, so a server restart means logging in again. */
export function createAdminAuth(password: string): AdminAuth {
  const tokens = new Set<string>()
  let failures = 0
  let lockedUntil = 0

  return {
    login(attempt, now) {
      if (now < lockedUntil) return { ok: false, error: 'locked' }
      if (attempt !== password) {
        failures += 1
        if (failures >= MAX_FAILURES) {
          failures = 0
          lockedUntil = now + LOCK_MS
        }
        return { ok: false, error: 'wrong-password' }
      }
      failures = 0
      const token = randomBytes(24).toString('hex')
      tokens.add(token)
      return { ok: true, token: token as AdminToken }
    },
    verify(token): token is AdminToken {
      return typeof token === 'string' && tokens.has(token)
    },
  }
}
