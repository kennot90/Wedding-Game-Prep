import type { CSSProperties } from 'react'
import type { Pan, Slide } from './welcomeScenes'

/** One photo full screen with a slow pan; a portrait stands whole over a blurred copy of itself. */
export function PhotoSlide({
  slide,
  state,
  onBroken,
}: {
  slide: Slide
  state: string
  onBroken: (url: string) => void
}) {
  const { layout } = slide
  return (
    <div className={`scr-scene scr-scene--${layout.kind} ${state}`}>
      <Backdrop slide={slide} blurred={layout.kind === 'framed'} onBroken={onBroken} />
      {layout.kind === 'framed' && (
        <div className="scr-scene__photo" style={{ aspectRatio: layout.aspect }}>
          <img className="scr-kb scr-kb--gentle" src={slide.url} alt="" />
        </div>
      )}
    </div>
  )
}

/** A photo filling the screen with a slow pan; blurred and dimmed when something sits on top of it. */
export function Backdrop({
  slide,
  blurred,
  onBroken,
}: {
  slide: Slide
  blurred: boolean
  onBroken: (url: string) => void
}) {
  return (
    <img
      className={`scr-scene__media scr-kb${blurred ? ' scr-scene__media--blurred' : ''}`}
      src={slide.url}
      alt=""
      style={{ ...panStyle(slide.layout.pan), objectPosition: slide.layout.kind === 'bleed' ? '50% 50%' : '50% 40%' }}
      onError={() => onBroken(slide.url)}
    />
  )
}

function panStyle(pan: Pan): CSSProperties & Record<'--kb-from' | '--kb-to', string> {
  return { '--kb-from': pan.from, '--kb-to': pan.to }
}
