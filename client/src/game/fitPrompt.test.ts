import { describe, expect, it } from 'vitest'
import { MIN_PROMPT_FIT, largestFit } from './fitPrompt'

describe('largestFit', () => {
  it('keeps full size when the text already fits', () => {
    expect(largestFit(() => true)).toBe(1)
  })

  it('finds the largest scale that fits, within half a percent', () => {
    expect(largestFit((s) => s <= 0.8)).toBeGreaterThan(0.795)
    expect(largestFit((s) => s <= 0.8)).toBeLessThanOrEqual(0.8)
  })

  it('never goes below the minimum, even when nothing fits', () => {
    expect(largestFit(() => false)).toBe(MIN_PROMPT_FIT)
  })

  it('always returns a scale that fits when one at or above the minimum does', () => {
    for (let limit = 0.5; limit < 1; limit += 0.013) {
      const scale = largestFit((s) => s <= limit, 0.5)
      expect(scale).toBeLessThanOrEqual(limit)
      expect(limit - scale).toBeLessThan(0.005)
    }
  })

  it('takes the answer tiles down to their lower minimum of half size', () => {
    expect(largestFit((s) => s <= 0.55, 0.5)).toBeGreaterThan(0.545)
    expect(largestFit(() => false, 0.5)).toBe(0.5)
  })

  it('tries full size first and then at most 7 more sizes, since each try lays out the page again', () => {
    let tries = 0
    largestFit((s) => (tries++, s <= 0.7))
    expect(tries).toBe(8)
  })
})
