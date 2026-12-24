import { describe, expect, it } from 'vitest'
import { PER_PAGE_MAX } from '../../../../shared/event'
import { automaticSizes, resizeSlide, pagesOf, placements, windowAspect, type Print } from './polaroids'

describe('pagesOf', () => {
  const letters = (n: number) => 'abcdefghijklmnopqrstuvwxyz'.slice(0, n).split('')

  it('splits an album into even pages, fuller first, never a single print when there are more', () => {
    expect(PER_PAGE_MAX).toBe(3)
    const sizes = (n: number, per?: number) => pagesOf(letters(n), per).map((page) => page.length)
    expect(sizes(0)).toEqual([])
    expect(sizes(2)).toEqual([2])
    expect(sizes(3)).toEqual([3])
    expect(sizes(4)).toEqual([2, 2])
    expect(sizes(7)).toEqual([3, 2, 2])
    expect(sizes(15)).toEqual([3, 3, 3, 3, 3])
    expect(sizes(16)).toEqual([3, 3, 3, 3, 2, 2])
    expect(sizes(6, 2)).toEqual([2, 2, 2])
  })

  it('shows every photo exactly once per pass, in order: nothing repeats', () => {
    for (let n = 1; n <= 20; n++)
      for (const per of [1, 2, 3]) expect(pagesOf(letters(n), per).flat()).toEqual(letters(n))
  })
})

describe('custom slide counts', () => {
  it('splits a slide and moves boundaries without reordering photos', () => {
    const split = resizeSlide([3, 2], 0, 1)
    expect(split).toEqual([1, 2, 2])
    const sizes = resizeSlide(split, 1, 3)
    expect(pagesOf(['A', 'B', 'C', 'D', 'E'], 3, sizes)).toEqual([['A'], ['B', 'C', 'D'], ['E']])
    expect(resizeSlide([3, 2], 1, 3)).toEqual([2, 3])
    expect(resizeSlide([3, 2], 0, 2)).toEqual([2, 3])
  })
  it('accounts for every photo when resizing any slide', () => {
    for (let n = 1; n <= 15; n++)
      for (const per of [1, 2, 3]) {
        const sizes = automaticSizes(n, per)
        for (const i of sizes.keys())
          for (const wanted of [1, 2, 3]) {
            const resized = resizeSlide(sizes, i, wanted)
            expect(resized.reduce((a, b) => a + b, 0)).toBe(n)
            expect(resized.every((size) => size >= 1 && size <= 3)).toBe(true)
            if (n >= wanted) expect(resized).toContain(wanted)
          }
      }
  })
})

describe('placements', () => {
  const print = (aspect: number): Print => ({ url: `${aspect}`, aspect })
  /** The print's box before tilting, in design pixels, from its centre, width and window shape. */
  const box = (p: { x: number; y: number; width: number }, aspect: number) => {
    const height = (p.width - 44) / windowAspect(aspect) + 22 + 92
    return { left: p.x - p.width / 2, right: p.x + p.width / 2, top: p.y - height / 2, bottom: p.y + height / 2 }
  }

  it('lays one to three prints in a row on the stage, apart, small enough to hide phone quality', () => {
    for (const aspects of [
      [4 / 3],
      [3 / 4, 4 / 3],
      [4 / 3, 3 / 4, 4 / 3],
      [3 / 4, 3 / 4, 3 / 4],
      [4 / 3, 4 / 3, 4 / 3],
    ]) {
      const placed = placements(aspects.map(print))
      expect(placed).toHaveLength(aspects.length)
      const boxes = placed.map((p, i) => box(p, aspects[i]))
      for (const [i, b] of boxes.entries()) {
        expect(placed[i].width).toBeGreaterThanOrEqual(400)
        expect(placed[i].width).toBeLessThanOrEqual(800)
        expect(Math.abs(placed[i].tilt)).toBeLessThanOrEqual(6)
        // Clear of the edges, and below the heading.
        expect(b.left).toBeGreaterThan(30)
        expect(b.right).toBeLessThan(1890)
        expect(b.top).toBeGreaterThan(180)
        expect(b.bottom).toBeLessThan(1050)
        // A clear gap to the next print, wide enough that a few degrees of tilt cannot reach its photo.
        if (i > 0) expect(b.left - boxes[i - 1].right).toBeGreaterThanOrEqual(30)
      }
    }
  })

  it('places at most three, and a mirrored album tilts the other way', () => {
    const five = [1, 1, 1, 1, 1].map(print)
    expect(placements(five)).toHaveLength(3)
    expect(placements(five, true).map((p) => p.tilt)).toEqual(placements(five).map((p) => -p.tilt))
    expect(placements([])).toEqual([])
  })

  it('keeps every photo window between 3:4 and 4:3', () => {
    expect(windowAspect(16 / 9)).toBe(4 / 3)
    expect(windowAspect(9 / 16)).toBe(3 / 4)
    expect(windowAspect(1)).toBe(1)
  })
})
