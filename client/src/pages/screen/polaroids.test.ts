import { describe, expect, it } from 'vitest'
import { placements, windowAspect, type Print } from './polaroids'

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
