import { useEffect, useState } from 'react'
import { z } from 'zod'
import { EventInfoSchema, SlideshowSchema, type EventInfo, type Slideshow } from '../../../../shared/event'
import type { LoadedAlbum } from './welcomeScenes'

// The event's words and the slideshow albums, shared by the Welcome loop and the photo breaks.

const RETRY_MS = 30_000
const ConfigSchema = z.object({ event: EventInfoSchema })

export interface ScreenContent {
  /** Null until the server first answers. */
  event: EventInfo | null
  /** The albums whose photos downloaded and decoded; null while they load. */
  albums: LoadedAlbum[] | null
  /** Leaves out a photo, by its url, that failed to show after all. */
  drop: (url: string) => void
}

/** Loaded once when the screen opens, so a photo break mid-game never opens on a blank screen. */
export function useScreenContent(): ScreenContent {
  const event = useRetried('/api/config', (body) => ConfigSchema.parse(body).event)
  const slideshow = useRetried('/api/slideshow', (body) => SlideshowSchema.parse(body), { albums: [] })
  const [albums, setAlbums] = useState<LoadedAlbum[] | null>(null)

  // Waits for every photo, so a loop starts complete; a photo that fails to load is left out.
  useEffect(() => {
    if (slideshow === null) return
    let live = true
    const wanted = albumsOf(slideshow)
    const urls = wanted.flatMap((a) => a.prints.map((p) => p.url))
    void Promise.allSettled(urls.map(preload)).then((results) => {
      const failed = new Set(urls.filter((_, i) => results[i].status === 'rejected'))
      if (live) setAlbums(without(wanted, failed))
    })
    return () => {
      live = false
    }
  }, [slideshow])

  return { event, albums, drop: (url) => setAlbums((a) => a && without(a, new Set([url]))) }
}

function albumsOf({ albums }: Slideshow): LoadedAlbum[] {
  return albums.map(({ id, title, perPage, photos }) => ({
    id,
    title,
    perPage,
    prints: photos.map((p) => ({ url: p.url, aspect: p.width / p.height })),
  }))
}

function without(albums: readonly LoadedAlbum[], urls: ReadonlySet<string>): LoadedAlbum[] {
  return albums.map((a) => ({ ...a, prints: a.prints.filter((p) => !urls.has(p.url)) }))
}

function preload(url: string): Promise<void> {
  const img = new Image()
  img.src = url
  return img.decode()
}

/**
 * GET `url`, parsed; null until it first answers. Retried until it does, since the screen may be up before the
 * server. `fallback`, when given, is used meanwhile, so the screen starts rather than stay dark.
 */
function useRetried<T>(url: string, parse: (body: unknown) => T, fallback?: T): T | null {
  const [value, setValue] = useState<T | null>(null)
  useEffect(() => {
    let stopped = false
    let timer: number | undefined
    const load = async () => {
      try {
        const res = await fetch(url)
        const parsed = parse(await res.json())
        if (!stopped) setValue(parsed)
      } catch {
        if (stopped) return
        if (fallback !== undefined) setValue((v) => v ?? fallback)
        timer = window.setTimeout(load, RETRY_MS)
      }
    }
    void load()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
    // `parse` and `fallback` are fixed per call site; the url alone decides what is fetched.
  }, [url])
  return value
}
