import { describe, expect, it } from 'vitest'
import { createAdminAuth } from './auth'

describe('createAdminAuth', () => {
  it('issues a token that verifies only for the right password', () => {
    const auth = createAdminAuth('secret')
    expect(auth.login('nope', 0)).toEqual({ ok: false, error: 'wrong-password' })
    const res = auth.login('secret', 0)
    expect(res.ok).toBe(true)
    expect(res.ok && auth.verify(res.token)).toBe(true)
    expect(auth.verify('made-up-token-123456')).toBe(false)
  })

  it('locks for a minute after five wrong tries', () => {
    const auth = createAdminAuth('secret')
    for (let i = 0; i < 5; i++) auth.login('nope', 1000)
    expect(auth.login('secret', 2000)).toEqual({ ok: false, error: 'locked' })
    expect(auth.login('secret', 62_000).ok).toBe(true)
  })
})
