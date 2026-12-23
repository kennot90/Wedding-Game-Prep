import { describe, expect, it } from 'vitest'
import { contains, layoutReveal, overlaps, type Rect, type RevealLayoutArgs } from './revealLayout'

const screen: Rect = { x: 0, y: 0, w: 1200, h: 700 }
const BADGE = 56
const badgeRect = (c: { x: number; y: number }): Rect => ({
  x: c.x - BADGE / 2,
  y: c.y - BADGE / 2,
  w: BADGE,
  h: BADGE,
})
// Answer pin tip at (600, 350).
const pin: Rect = { x: 573, y: 274, w: 54, h: 76 }

function args(over: Partial<RevealLayoutArgs>): RevealLayoutArgs {
  return {
    pin,
    spots: [],
    badgeSize: BADGE,
    badgeArea: screen,
    card: { w: 450, h: 160 },
    cardArea: screen,
    gap: 20,
    ...over,
  }
}

function expectNothingCovered(layout: ReturnType<typeof layoutReveal>, a: RevealLayoutArgs) {
  const badges = layout.badges.map(badgeRect)
  const shapes = [a.pin, ...badges, ...(layout.card ? [layout.card] : [])]
  for (let i = 0; i < shapes.length; i++) {
    for (let j = i + 1; j < shapes.length; j++) expect(overlaps(shapes[i]!, shapes[j]!)).toBe(false)
  }
  for (const b of badges) expect(contains(a.badgeArea, b)).toBe(true)
  if (layout.card) expect(contains(a.cardArea, layout.card)).toBe(true)
}

describe('layoutReveal', () => {
  it('leaves a badge on its guess when nothing is in the way', () => {
    const a = args({ spots: [{ x: 300, y: 500 }] })
    expect(layoutReveal(a).badges).toEqual([{ x: 300, y: 500 }])
  })

  it('moves badges stacked on the answer apart and off the pin', () => {
    const a = args({
      spots: [
        { x: 600, y: 350 },
        { x: 601, y: 351 },
        { x: 603, y: 349 },
      ],
    })
    const layout = layoutReveal(a)
    expectNothingCovered(layout, a)
    expect(layout.card).not.toBeNull()
  })

  it('puts the card beside the pin, on the right when it can', () => {
    const layout = layoutReveal(args({}))
    expect(layout.card!.x).toBeGreaterThan(pin.x + pin.w)
    expect(layout.card!.y).toBeLessThan(pin.y + pin.h)
  })

  it('keeps the card off badges next to the pin', () => {
    const a = args({
      spots: [
        { x: 700, y: 312 },
        { x: 760, y: 312 },
        { x: 820, y: 312 },
      ],
    })
    const layout = layoutReveal(a)
    expectNothingCovered(layout, a)
  })

  it('keeps everything inside the clear area when the answer is at its top edge', () => {
    const top: Rect = { x: 573, y: 0, w: 54, h: 76 }
    const a = args({
      pin: top,
      spots: [
        { x: 600, y: 80 },
        { x: 640, y: 90 },
      ],
    })
    expectNothingCovered(layoutReveal(a), a)
  })

  it('uses a strip the badges may not enter when the map is crowded', () => {
    const a = args({
      pin: { x: 273, y: 100, w: 54, h: 76 },
      spots: [
        { x: 100, y: 40 },
        { x: 300, y: 40 },
        { x: 500, y: 40 },
      ],
      badgeArea: { x: 0, y: 0, w: 600, h: 200 },
      cardArea: { x: 0, y: 0, w: 600, h: 300 },
      card: { w: 450, h: 80 },
    })
    const layout = layoutReveal(a)
    expectNothingCovered(layout, a)
    expect(layout.card!.y).toBeGreaterThanOrEqual(200)
  })

  it('reports no card spot when the area is too small for it', () => {
    expect(layoutReveal(args({ cardArea: { x: 0, y: 0, w: 300, h: 100 } })).card).toBeNull()
  })
})
