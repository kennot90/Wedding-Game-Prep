import { describe, expect, it } from 'vitest'
import type { Print } from './polaroids'
import { breakPhotoMs, defaultTiming } from '../../../../shared/event'
import {
  breakSlide,
  nextScene,
  sceneKey,
  sceneMs,
  sceneSequence,
  slideOf,
  slidesFrom,
  type LoadedAlbum,
} from './welcomeScenes'

const print = (name: string, width: number, height: number): Print => ({
  url: `/media/slideshow/${name}.webp`,
  aspect: width / height,
})
const album = (id: string, prints: Print[]): LoadedAlbum => ({
  id,
  title: { en: id, zh: id },
  prints,
})

const places = album('places', [print('sea', 1600, 1200), print('hills', 1200, 1600), print('dunes', 1600, 1200)])
const city = album('city', [print('skyline', 1920, 1080), print('tower', 1080, 1920)])

describe('welcome loop', () => {
  it('fills the screen with a landscape and frames a portrait whole', () => {
    expect(slideOf(print('wide', 1920, 1080), 0).layout.kind).toBe('bleed')
    expect(slideOf(print('square', 1000, 1000), 0).layout).toMatchObject({ kind: 'framed', aspect: 1 })
    expect(slideOf(print('tall', 900, 1600), 0).layout).toMatchObject({ kind: 'framed', aspect: 900 / 1600 })
  })

  it('runs the welcome card, then each album, the card over the first photo', () => {
    const scenes = sceneSequence([places, city])
    expect(scenes.map(sceneKey)).toEqual(['welcome', 'album:places', 'album:city'])
    expect(scenes[0]).toMatchObject({ kind: 'welcome', backdrop: { url: '/media/slideshow/sea.webp' } })
    expect(scenes[2]).toMatchObject({ kind: 'album', backdrop: { url: '/media/slideshow/skyline.webp' } })
  })

  it('tilts every other album the other way', () => {
    const mirrors = sceneSequence([places, city, places]).flatMap((s) => (s.kind === 'album' ? [s.mirror] : []))
    expect(mirrors).toEqual([false, true, false])
  })

  it('leaves out an album with no photos, and is just the card with none at all', () => {
    expect(sceneSequence([album('empty', []), city]).map(sceneKey)).toEqual(['welcome', 'album:city'])
    expect(sceneSequence([])).toEqual([{ kind: 'welcome', backdrop: null }])
  })

  it('shows one timed slide per album regardless of its photo count', () => {
    const [welcome, first, second] = sceneSequence([{ ...places, pageMs: 5000 }, city])
    expect(sceneMs(welcome)).toBe(defaultTiming.welcomeSeconds * 1000)
    expect(sceneMs(first)).toBe(5000)
    expect(sceneMs(second)).toBe(defaultTiming.seconds * 1000)
  })

  it('wraps round, and starts again from the card when the scene on screen has gone', () => {
    const scenes = sceneSequence([places, city])
    expect(sceneKey(nextScene(scenes, 'welcome'))).toBe('album:places')
    expect(sceneKey(nextScene(scenes, 'album:city'))).toBe('welcome')
    expect(sceneKey(nextScene(scenes, 'album:gone'))).toBe('welcome')
  })
})

describe('photo breaks', () => {
  const slides = slidesFrom([places, city])
  const names = (nth: number, times: number[]) =>
    times.map((t) => breakSlide(slides, nth, t, 15_000)?.slide.url.replace(/^.*\/|\.webp$/g, ''))

  it('shows every album photo, in order', () => {
    expect(slides.map((s) => s.url.replace(/^.*\/|\.webp$/g, ''))).toEqual([
      'sea',
      'hills',
      'dunes',
      'skyline',
      'tower',
    ])
  })

  it('shows two photos per break, and the next break shows two different ones', () => {
    expect(names(0, [0, 14_999, 15_000])).toEqual(['sea', 'sea', 'hills'])
    expect(names(1, [0, 15_000])).toEqual(['dunes', 'skyline'])
  })

  it('keeps turning through the photos when a break runs long, and wraps round', () => {
    expect(names(0, [30_000, 45_000, 60_000, 75_000])).toEqual(['dunes', 'skyline', 'tower', 'sea'])
    expect(breakSlide(slides, 0, 31_000, 15_000)?.n).toBe(2)
  })

  it('copes with a clock a little behind the server, and with no photos', () => {
    expect(breakSlide(slides, 0, -500, 15_000)).toMatchObject({ n: 0, slide: { url: '/media/slideshow/sea.webp' } })
    expect(breakSlide([], 0, 0, 15_000)).toBeNull()
  })
})

it('continues with the next photo at the next automatic break and protects short breaks', () => {
  const slides = slidesFrom([places, city])
  const ms = breakPhotoMs(30)
  expect(ms).toBe(15000)
  expect(breakSlide(slides, 0, 29999, ms)?.slide).toBe(slides[1])
  expect(breakSlide(slides, 1, 0, ms)?.slide).toBe(slides[2])
  expect(breakPhotoMs(3)).toBe(5000)
})
