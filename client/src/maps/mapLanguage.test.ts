import { describe, expect, it } from 'vitest'
import { reloadForMapLanguage } from './mapLanguage'

describe('reloadForMapLanguage', () => {
  it('waits while the guest is answering or looking at the answer', () => {
    expect(reloadForMapLanguage('en', 'zh', 'question')).toBe(false)
    expect(reloadForMapLanguage('en', 'zh', 'reveal')).toBe(false)
  })

  it('reloads at the next quiet stage', () => {
    expect(reloadForMapLanguage('en', 'zh', 'leaderboard')).toBe(true)
    expect(reloadForMapLanguage('zh', 'en', 'lobby')).toBe(true)
    expect(reloadForMapLanguage('en', 'zh', 'podium')).toBe(true)
  })

  it('never reloads when the map already matches or no Google map has loaded', () => {
    expect(reloadForMapLanguage('zh', 'zh', 'leaderboard')).toBe(false)
    expect(reloadForMapLanguage(null, 'zh', 'leaderboard')).toBe(false)
  })
})
