import { useQuizLanguages } from '../../lang'
import { languageTag } from '../../../../shared/quiz'
import { slideText } from '../../../../shared/i18n'
import { type CSSProperties } from 'react'
import { placements, windowAspect } from './polaroids'
import type { LoadedAlbum } from './welcomeScenes'
import './polaroids.css'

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
  const languages = useQuizLanguages()
  const [first, second] = languages
  const primary = slideText(languages, album.title)
  const { title, prints } = album
  const placed = placements(prints, mirror)
  return (
    <>
      <header className="scr-polaroids__heading">
        <div className="scr-polaroids__title">
          <span className="scr-polaroids__script" lang={languageTag(first)}>
            {primary}
          </span>
          {/* The same words twice (a name, an English-only title) read as a stutter, so show them once. */}
          {title[second] && title[second] !== primary && (
            <span className="scr-polaroids__brush" lang={languageTag(second)}>
              {title[second]}
            </span>
          )}
        </div>
      </header>
      {placed.map((spot, i) => {
        const print = prints[i]
        const style: PrintStyle = {
          left: `calc(${spot.x} * var(--u))`,
          top: `calc(${spot.y} * var(--u))`,
          width: `calc(${spot.width} * var(--u))`,
          '--tilt': `${spot.tilt}deg`,
          '--i': i,
        }
        return (
          <figure key={print.url} className="scr-print" style={style}>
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
