import type { I18nText } from '../../../../shared/quiz'
import { PAGE_MS, pagesOf, type Print } from './polaroids'

// The Welcome loop on the big screen, from guests arriving until the game: the welcome card (event, names, date,
// QR code), then each slideshow album as polaroid prints, and round again. Photo breaks show the same photos full
// screen.

/** A slow pan and zoom, as two CSS transforms. Scaled about the centre, so the pan never shows an edge. */
export interface Pan {
  from: string
  to: string
}

/**
 * `bleed`: a landscape photo fills the screen. `framed`: a portrait stands whole and sharp in the middle,
 * full height, over a blurred copy of itself, so no head is ever cropped.
 */
export type PhotoLayout = { kind: 'bleed'; pan: Pan } | { kind: 'framed'; aspect: number; pan: Pan }

export interface Slide {
  url: string
  layout: PhotoLayout
}

/** An album whose photos downloaded and decoded. */
export interface LoadedAlbum {
  id: string
  title: I18nText
  perPage: number
  slideSizes?: number[]
  prints: Print[]
  pageMs?: number
}

export type Scene =
  | { kind: 'welcome'; backdrop: Slide | null }
  /** All of the album's prints, shown a page at a time (polaroids.ts, pagesOf). */
  | { kind: 'album'; album: LoadedAlbum; mirror: boolean; backdrop: Slide | null }

export const WELCOME_MS = 12_000

/** How long a scene stays: an album stays for every page of its prints. */
export function sceneMs(scene: Scene, welcomeMs = WELCOME_MS): number {
  switch (scene.kind) {
    case 'welcome':
      return welcomeMs
    case 'album':
      return (
        pagesOf(scene.album.prints, scene.album.perPage, scene.album.slideSizes).length *
        (scene.album.pageMs ?? PAGE_MS)
      )
    default: {
      const _exhaustive: never = scene
      return _exhaustive
    }
  }
}

const PANS: readonly Pan[] = [drift(2, 1), drift(-1.5, 1), drift(-2, 1), drift(1.5, -1)]

function drift(dx: number, dy: number): Pan {
  return { from: `scale(1.08) translate(${-dx}%, ${-dy}%)`, to: `scale(1.14) translate(${dx}%, ${dy}%)` }
}

/** Wider than this fills the screen; anything narrower would lose too much top and bottom, so it is framed. */
const BLEED_FROM_ASPECT = 1.3

/** A photo full screen; the n-th gets the n-th pan, so photos in a row drift different ways. */
export function slideOf(print: Print, n: number): Slide {
  const pan = PANS[n % PANS.length]
  return {
    url: print.url,
    layout: print.aspect >= BLEED_FROM_ASPECT ? { kind: 'bleed', pan } : { kind: 'framed', aspect: print.aspect, pan },
  }
}

/** Every photo of every album, in order, as full-screen slides for the photo breaks. */
export function slidesFrom(albums: readonly LoadedAlbum[]): Slide[] {
  return albums.flatMap((a) => a.prints).map(slideOf)
}

/**
 * One loop, built from the albums that loaded: the welcome card over the first photo, then each album over a
 * blurred copy of its own first photo. An album with no prints has no scene; with none at all it is just the card.
 */
export function sceneSequence(albums: readonly LoadedAlbum[]): Scene[] {
  const withPrints = albums.filter((a) => a.prints.length > 0)
  const first = withPrints[0]?.prints[0]
  return [
    { kind: 'welcome', backdrop: first ? slideOf(first, 0) : null },
    ...withPrints.map(
      (album, i): Scene => ({ kind: 'album', album, mirror: i % 2 === 1, backdrop: slideOf(album.prints[0], i + 1) }),
    ),
  ]
}

export function sceneKey(scene: Scene): string {
  switch (scene.kind) {
    case 'welcome':
      return 'welcome'
    case 'album':
      return `album:${scene.album.id}`
    default: {
      const _exhaustive: never = scene
      return _exhaustive
    }
  }
}

/** The scene after the one keyed `current`, wrapping round; the first if it is gone (a photo that broke). */
export function nextScene(scenes: readonly Scene[], current: string | null): Scene {
  const at = scenes.findIndex((s) => sceneKey(s) === current)
  return scenes[(at + 1) % scenes.length]
}

/** Photos each photo break shows when it runs by itself. The next break starts that many photos further on. */
export const PHOTOS_PER_BREAK = 2

/**
 * The photo up `elapsedMs` into photo break `nth` (counting from 0), and which turn it is (`n`), so two breaks
 * show different photos and a screen reloaded mid-break lands on the same one. Null with no photos.
 */
export function breakSlide(
  slides: readonly Slide[],
  nth: number,
  elapsedMs: number,
  slideMs: number,
): { slide: Slide; n: number } | null {
  if (slides.length === 0) return null
  const n = Math.max(0, Math.floor(elapsedMs / slideMs))
  return { slide: slides[(nth * PHOTOS_PER_BREAK + n) % slides.length], n }
}
