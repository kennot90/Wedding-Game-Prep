import { PER_PAGE_MAX } from '../../../../shared/event'

// Slideshow photos as polaroid prints on the big screen: a few at a time, a page after a page, so phone snapshots
// never have to fill the whole projector.

export interface Print {
  url: string
  /** The photo's own width over height. */
  aspect: number
}

/** How long each page of prints lies on screen before the cards flip over to the next page. */
export const PAGE_MS = 7000

/** Balance automatic slides, fuller ones first. Four photos at a limit of three become two pairs. */
export function automaticSizes(total: number, per: number = PER_PAGE_MAX): number[] {
  const count = Math.ceil(total / per)
  return Array.from({ length: count }, (_, i) => Math.floor(total / count) + (i < total % count ? 1 : 0))
}

export function pagesOf<T>(
  prints: readonly T[],
  per: number = PER_PAGE_MAX,
  sizes = automaticSizes(prints.length, per),
): T[][] {
  let from = 0
  return sizes.map((size) => {
    const page = prints.slice(from, from + size)
    from += size
    return page
  })
}

/** Keep photo order. Spill into the next slide or split off a new one. Grow from the next
 * slides first, borrowing from the left only when the end of the album is reached. */
export function resizeSlide(sizes: readonly number[], index: number, size: number): number[] {
  const next = [...sizes]
  const extra = next[index] - size
  next[index] = size
  if (extra > 0) {
    if (next[index + 1] + extra <= PER_PAGE_MAX) next[index + 1] += extra
    else next.splice(index + 1, 0, extra)
  } else {
    let need = -extra
    for (const step of [1, -1]) {
      for (let i = index + step; need > 0 && i >= 0 && i < next.length; i += step) {
        const take = Math.min(next[i], need)
        next[i] -= take
        need -= take
      }
    }
    if (need) return [...sizes]
  }
  return next.filter(Boolean)
}

/**
 * The photo window's shape: the photo's own, held between 3:4 and 4:3, so a selfie with a face at the very edge
 * keeps it and a panorama does not become a strip.
 */
export function windowAspect(aspect: number): number {
  return Math.min(4 / 3, Math.max(3 / 4, aspect))
}

/** Where a print lies on the 1920×1080 stage, in design pixels: its centre, its width and its tilt in degrees. */
export interface Placement {
  x: number
  y: number
  width: number
  tilt: number
}

/** The white frame around the photo: sides and top, and the deeper bottom a polaroid has. */
export const BORDER = { side: 22, bottom: 92 }

/**
 * The layouts for one to three prints: a loose row, centred under the heading, every print clear of the next so
 * none covers a face. Tilts alternate within ±6°. `photoHeight` is the tallest a photo window may be, so a
 * portrait print stays below the heading.
 */
const ROWS: readonly {
  width: number
  gap: number
  photoHeight: number
  centreY: number
  tilts: number[]
  dy: number[]
}[] = [
  { width: 780, gap: 0, photoHeight: 740, centreY: 618, tilts: [-3], dy: [0] },
  { width: 780, gap: 110, photoHeight: 740, centreY: 618, tilts: [-4, 3], dy: [-2, 4] },
  { width: 580, gap: 40, photoHeight: 660, centreY: 645, tilts: [-4, 2, -3], dy: [4, -2, 6] },
]

/** `mirror` flips the tilts, so two albums in a row do not look like a replay of each other. */
export function placements(prints: readonly Print[], mirror = false): Placement[] {
  const count = Math.min(prints.length, ROWS.length)
  if (count < 1) return []
  const row = ROWS[count - 1]
  const pitch = row.width + row.gap
  return prints.slice(0, count).map((print, i) => {
    const photoWidth = Math.min(row.width - 2 * BORDER.side, row.photoHeight * windowAspect(print.aspect))
    return {
      x: 960 + (i - (count - 1) / 2) * pitch,
      y: row.centreY + row.dy[i],
      width: Math.round(photoWidth + 2 * BORDER.side),
      tilt: (mirror ? -1 : 1) * row.tilts[i],
    }
  })
}
