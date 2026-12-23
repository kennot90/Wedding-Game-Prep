import { describe, expect, it } from 'vitest'
import { createServerClock, remainingMs } from './socket'

describe('server clock', () => {
  it('a phone whose clock is 10 minutes fast still shows the server countdown', () => {
    const serverNow = 1_000_000
    const phoneNow = serverNow + 600_000
    const offset = createServerClock().offset(serverNow, phoneNow)
    expect(remainingMs({ kind: 'running', deadline: serverNow + 30_000 }, offset, phoneNow)).toBe(30_000)
    expect(remainingMs({ kind: 'running', deadline: serverNow + 30_000 }, offset, phoneNow + 40_000)).toBe(0)
  })

  it('a snapshot stuck behind a photo download does not add seconds to the countdown', () => {
    const clock = createServerClock()
    expect(clock.offset(10_000, 10_300)).toBe(-300) // 300 ms in transit
    // Sent at server time 20 000 but arrived 4 s late: the phone must not think it is 4 s earlier than it is.
    expect(clock.offset(20_000, 24_300)).toBe(-300)
    // A quicker one later is better still.
    expect(clock.offset(30_000, 30_100)).toBe(-100)
  })

  it('forgets readings older than two minutes, so a corrected phone clock is picked up', () => {
    const clock = createServerClock()
    clock.offset(0, 100)
    expect(clock.offset(130_000, 135_000)).toBe(-5_000)
  })

  it('drops readings taken before the phone clock jumped back', () => {
    const clock = createServerClock()
    expect(clock.offset(50_000, 50_000)).toBe(0)
    // The phone's clock is set back 20 s: the old reading would make the countdown 20 s short.
    expect(clock.offset(61_000, 41_000)).toBe(20_000)
  })

  it('a paused timer shows its frozen remainder', () => {
    expect(remainingMs({ kind: 'paused', remainingMs: 12_000 }, 999, 0)).toBe(12_000)
  })
})
