// Where the reveal map's numbered badges and answer card go, in screen pixels.
// Pure geometry, so the "nothing important is covered" rule can be tested without a map.

export interface Point {
  x: number
  y: number
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

export function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w &&
    inner.y + inner.h <= outer.y + outer.h
  )
}

function grow(r: Rect, by: number): Rect {
  return { x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by }
}

function square(center: Point, size: number): Rect {
  return { x: center.x - size / 2, y: center.y - size / 2, w: size, h: size }
}

/** The smallest rect covering both: a nudged badge plus the leader line back to its true spot. */
function cover(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }
}

const DIAGONAL = Math.SQRT1_2
// Below the spot first: the answer pin stands above its tip, so a guess on the answer clears it there.
const NUDGES: Point[] = [
  { x: DIAGONAL, y: DIAGONAL },
  { x: -DIAGONAL, y: DIAGONAL },
  { x: 0, y: 1 },
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: DIAGONAL, y: -DIAGONAL },
  { x: -DIAGONAL, y: -DIAGONAL },
  { x: 0, y: -1 },
]
const MAX_NUDGE_STEPS = 3

export interface RevealLayoutArgs {
  /** The answer pin's outline. */
  pin: Rect
  /** Projected guesses of the numbered pins, best first. */
  spots: Point[]
  badgeSize: number
  /** Where badges may go: inside the map, clear of the overlay cards. */
  badgeArea: Rect
  card: { w: number; h: number }
  /** Where the answer card may go. */
  cardArea: Rect
  /** Breathing room between the card and anything it must not touch. */
  gap: number
}

export interface RevealLayout {
  /** Centre of each numbered badge, in the same order as `spots`. */
  badges: Point[]
  /** Null when no spot in `cardArea` is clear. */
  card: Rect | null
}

export function layoutReveal(args: RevealLayoutArgs): RevealLayout {
  const badges = placeBadges(args)
  const taken = [
    args.pin,
    ...badges.map((center, i) => cover(square(center, args.badgeSize), square(args.spots[i]!, 1))),
  ]
  return { badges, card: placeCard(args, taken) }
}

/**
 * Each badge sits on its guess unless that would cover the answer pin or a better badge.
 * Then it moves out step by step, and the map draws a leader line back to the true spot.
 */
function placeBadges({ pin, spots, badgeSize, badgeArea }: RevealLayoutArgs): Point[] {
  const taken: Rect[] = [pin]
  const step = badgeSize * 1.1
  return spots.map((spot) => {
    const candidates = [spot]
    for (let k = 1; k <= MAX_NUDGE_STEPS; k++) {
      for (const d of NUDGES) candidates.push({ x: spot.x + d.x * step * k, y: spot.y + d.y * step * k })
    }
    const fits = (c: Point) => {
      const rect = square(c, badgeSize)
      // The fit puts a guess exactly half a badge from the edge, so allow for rounding.
      return contains(grow(badgeArea, 1), rect) && !taken.some((t) => overlaps(rect, t))
    }
    const center = candidates.find(fits) ?? spot
    taken.push(square(center, badgeSize))
    return center
  })
}

/**
 * Scans the card area for clear spots and takes the one nearest the answer pin's head. Vertical
 * distance counts triple, so the card sits beside the pin like a callout, and right beats left.
 */
function placeCard({ pin, card, cardArea, gap }: RevealLayoutArgs, taken: Rect[]): Rect | null {
  const blocked = taken.map((t) => grow(t, gap))
  const head = { x: pin.x + pin.w / 2, y: pin.y + pin.h * 0.4 }
  const step = Math.max(gap / 2, 4)
  let best: { rect: Rect; score: number } | null = null
  for (let y = cardArea.y; y + card.h <= cardArea.y + cardArea.h; y += step) {
    for (let x = cardArea.x; x + card.w <= cardArea.x + cardArea.w; x += step) {
      const rect = { x, y, w: card.w, h: card.h }
      if (blocked.some((b) => overlaps(rect, b))) continue
      const dx = x + card.w / 2 - head.x
      const score = Math.abs(dx) + 3 * Math.abs(y + card.h / 2 - head.y) + (dx < 0 ? 1 : 0)
      if (!best || score < best.score) best = { rect, score }
    }
  }
  return best?.rect ?? null
}
