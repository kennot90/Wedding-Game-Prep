import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createThrottle } from './throttle'

describe('draft throttle', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('sends the first move at once', () => {
    const sent: number[] = []
    createThrottle((v: number) => sent.push(v), 300).push(1)
    expect(sent).toEqual([1])
  })

  it('collapses a drag into the first and the latest move per window', () => {
    const sent: number[] = []
    const t = createThrottle((v: number) => sent.push(v), 300)
    t.push(1)
    t.push(2)
    t.push(3)
    vi.advanceTimersByTime(299)
    expect(sent).toEqual([1])
    vi.advanceTimersByTime(1)
    expect(sent).toEqual([1, 3])
  })

  it('keeps sending at most once per window while moves continue', () => {
    const sent: number[] = []
    const t = createThrottle((v: number) => sent.push(v), 300)
    for (let i = 0; i < 10; i++) {
      t.push(i)
      vi.advanceTimersByTime(100)
    }
    vi.advanceTimersByTime(1000)
    expect(sent).toEqual([0, 2, 5, 8, 9])
  })

  it('sends immediately again after a quiet window', () => {
    const sent: number[] = []
    const t = createThrottle((v: number) => sent.push(v), 300)
    t.push(1)
    vi.advanceTimersByTime(600)
    t.push(2)
    expect(sent).toEqual([1, 2])
  })

  it('cancel drops the pending move', () => {
    const sent: number[] = []
    const t = createThrottle((v: number) => sent.push(v), 300)
    t.push(1)
    t.push(2)
    t.cancel()
    vi.advanceTimersByTime(1000)
    expect(sent).toEqual([1])
    t.push(3)
    expect(sent).toEqual([1, 3])
  })
})
