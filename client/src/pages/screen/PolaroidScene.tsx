import { useQuizLanguages } from '../../lang'
import { languageTag } from '../../../../shared/quiz'
import { pick } from '../../../../shared/i18n'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { PAGE_MS, pagesOf, placements, windowAspect } from './polaroids'
import type { LoadedAlbum } from './welcomeScenes'
import './polaroids.css'

// An album as polaroid prints on a blurred copy of its first photo, a page of up to three at a time. The cards
// flip in one after another, and flip away before the next page, so every photo shows on every pass of the loop.

/** When the cards start flipping away, before the page's time is up. */
const FLIP_OUT_MS = 1000

type PrintStyle = CSSProperties & Record<'--tilt' | '--i', string | number>

export function Polaroids({
  album,
  mirror,
  onBroken,
}: {
  album: LoadedAlbum
  mirror: boolean
  onBroken: (url: string) => void
}) {
  const [first, second] = useQuizLanguages()
  const { title, prints, perPage, slideSizes } = album
  const pages = useMemo(() => pagesOf(prints, perPage, slideSizes), [prints, perPage, slideSizes])
  const [at, setAt] = useState({ page: 0, leaving: false })
  useEffect(() => {
    if (at.page >= pages.length - 1) return
    const id = window.setTimeout(
      () => setAt(at.leaving ? { page: at.page + 1, leaving: false } : { ...at, leaving: true }),
      at.leaving ? FLIP_OUT_MS : (album.pageMs ?? PAGE_MS) - FLIP_OUT_MS,
    )
    return () => window.clearTimeout(id)
  }, [at, pages.length, album.pageMs])
  const page = pages[Math.min(at.page, pages.length - 1)] ?? []
  const placed = placements(page, mirror)
  return (
    <>
      <header className="scr-polaroids__heading">
        <div className="scr-polaroids__title">
          <span className="scr-polaroids__script" lang={languageTag(first)}>
            {pick(first, title)}
          </span>
          {/* The same words twice (a name, an English-only title) read as a stutter, so show them once. */}
          {pick(second, title) !== pick(first, title) && (
            <span className="scr-polaroids__brush" lang={languageTag(second)}>
              {pick(second, title)}
            </span>
          )}
        </div>
      </header>
      {placed.map((spot, i) => {
        const print = page[i]
        const style: PrintStyle = {
          left: `calc(${spot.x} * var(--u))`,
          top: `calc(${spot.y} * var(--u))`,
          width: `calc(${spot.width} * var(--u))`,
          '--tilt': `${spot.tilt}deg`,
          '--i': i,
        }
        return (
          <figure
            key={`${at.page}:${print.url}`}
            className={at.leaving ? 'scr-print scr-print--away' : 'scr-print'}
            style={style}
          >
            <div className="scr-print__card">
              <img
                src={print.url}
                alt=""
                style={{ aspectRatio: windowAspect(print.aspect) }}
                onError={() => onBroken(print.url)}
              />
            </div>
          </figure>
        )
      })}
    </>
  )
}
