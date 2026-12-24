import { useEffect, useState } from 'react'
import { PresentationSchema, type EventInfo, type Presentation } from '../../../../shared/event'
import { pagesOf } from './polaroids'
import type { LoadedAlbum } from './welcomeScenes'

export interface ScreenContent {
  event: EventInfo | null
  albums: LoadedAlbum[] | null
  welcomeMs?: number
  version?: string
  drop: (url: string) => void
}

export function screenContent(show: Presentation): ScreenContent {
  return {
    event: show.event,
    version: show.version,
    welcomeMs: show.welcomeSeconds * 1000,
    albums: show.albums.map(({ id, title, perPage, photos, slideSizes }) => ({
      id,
      title,
      perPage,
      slideSizes,
      pageMs: show.seconds * 1000,
      prints: photos.map((p) => ({ url: p.url, aspect: p.width / p.height })),
    })),
    drop: () => {},
  }
}

export async function loadPresentation(since?: string) {
  const response = await fetch('/api/slideshow' + (since ? '?since=' + encodeURIComponent(since) : ''), {
    cache: 'no-store',
  })
  if (response.status === 204) return null
  if (!response.ok) throw new Error('Could not load the slideshow.')
  return PresentationSchema.parse(await response.json())
}

// Keep the last working show on screen through network outages and while the next photos load.
export function useScreenContent(): ScreenContent {
  const [content, setContent] = useState<ScreenContent>({ albums: null, event: null, drop: () => {} })
  useEffect(() => {
    let stopped = false
    let timer: number
    let version: string | undefined
    const refresh = async () => {
      try {
        const show = await loadPresentation(version)
        if (!show || stopped) return
        const next = screenContent(show)
        const albums = next.albums ?? []
        const failed = new Set<string>()
        await Promise.all(
          albums
            .flatMap((a) => a.prints)
            .map(async ({ url }) => {
              const image = new Image()
              image.src = url
              try {
                await image.decode()
              } catch {
                failed.add(url)
              }
            }),
        )
        if (stopped) return
        if (!failed.size) version = show.version
        const without = (list: LoadedAlbum[], bad: Set<string>) =>
          list.map((a) => {
            if (!bad.size) return a
            const pages = pagesOf(a.prints, a.perPage, a.slideSizes).map((group) =>
              group.filter((p) => !bad.has(p.url)),
            )
            return { ...a, prints: pages.flat(), slideSizes: pages.map((group) => group.length).filter(Boolean) }
          })
        setContent({
          ...next,
          albums: without(albums, failed),
          drop: (url) => setContent((c) => ({ ...c, albums: without(c.albums ?? [], new Set([url])) })),
        })
      } catch {
        // A projector can start before the server is ready.
      } finally {
        if (!stopped) timer = window.setTimeout(refresh, 4000)
      }
    }
    void refresh()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [])
  return content
}
