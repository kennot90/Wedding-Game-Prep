export interface Print {
  url: string
  /** The photo's own width over height. */
  aspect: number
}

/** Default duration of a single album. */
export const PAGE_MS = 7000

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
