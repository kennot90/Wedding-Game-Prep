import { useQuizLanguages } from '../../lang'
import { languageTag } from '../../../../shared/quiz'
import QRCode from 'qrcode'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { ScreenSnapshot } from '../../../../shared/protocol'
import { Bi } from './Bi'
import { st } from './strings'
import { bubbleFontSize, displayUrl, lobbyBubbles } from './logic'
import './lobby.css'

// Past this many guests the how-to steps make way for the name cloud; the QR card still says how to join.
const CROWDED_AT = 18

export function Lobby({ snap, names }: { snap: ScreenSnapshot; names: string[] }) {
  const [first, second] = useQuizLanguages()
  const qr = useQrCode(snap.joinUrl)
  const crowded = names.length > CROWDED_AT
  return (
    <div className={`scr-lobby ${crowded ? 'scr-lobby--crowded' : ''}`}>
      <section className="scr-lobby__story">
        <header className="scr-title">
          <h1 className="scr-title__en" lang={languageTag(first)}>
            {st(first, 'title')}
          </h1>
          <p className="scr-title__zh" lang={languageTag(second)}>
            {st(second, 'title')}
          </p>
          <Flourish />
        </header>

        {!crowded && (
          <ol className="scr-steps">
            <li>
              <Bi k="howTo1" />
            </li>
            <li>
              <Bi k="howTo2" />
            </li>
            <li>
              <Bi k="howTo3" />
            </li>
          </ol>
        )}

        <div className="scr-guests">
          <div className="scr-guests__count">
            <span className="scr-guests__number">{snap.players}</span>
            <Bi k={snap.players === 0 ? 'waitingForGuests' : 'guestsJoined'} />
          </div>
          <NameCloud names={names} />
        </div>
      </section>

      <section className="scr-join">
        <Bi k="scanToJoin" className="scr-join__head" layout="inline" />
        <div className="scr-join__qr">{qr && <img src={qr} alt="" />}</div>
        <Bi k="orVisit" className="scr-join__or" layout="inline" />
        <p className="scr-join__url">{displayUrl(snap.joinUrl)}</p>
        <div className="scr-join__room">
          <Bi k="roomCode" />
          <span className="scr-join__code">{snap.room}</span>
        </div>
      </section>
    </div>
  )
}

/** Every guest's name as a pastel bubble, sized so the whole room fits without scrolling. */
function NameCloud({ names }: { names: string[] }) {
  const ref = useRef<HTMLUListElement>(null)
  const area = useDesignSize(ref)
  const style: (CSSProperties & Record<'--bubble', number>) | undefined = area
    ? { '--bubble': bubbleFontSize(names, area) }
    : undefined
  return (
    <ul ref={ref} className="scr-cloud" style={style}>
      {lobbyBubbles(names).map(({ name, key, tint }, i) => (
        <li
          key={key}
          className={`scr-cloud__name scr-cloud__name--${tint}`}
          // The pop runs once on arrival; the float is offset per bubble so they drift out of step.
          style={{ animationDelay: `0s, ${(i % 7) * -0.9}s` }}
        >
          {name}
        </li>
      ))}
    </ul>
  )
}

/** The element's content box in design pixels (the stage is 1920×1080, scaled to the window). */
function useDesignSize(ref: RefObject<HTMLElement | null>): { w: number; h: number } | null {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const unit = Math.min(window.innerWidth / 1920, window.innerHeight / 1080)
      const style = getComputedStyle(el)
      const px = (v: string) => parseFloat(v) || 0
      const w = el.clientWidth - px(style.paddingLeft) - px(style.paddingRight)
      const h = el.clientHeight - px(style.paddingTop) - px(style.paddingBottom)
      setSize((old) => {
        const next = { w: Math.floor(w / unit), h: Math.floor(h / unit) }
        return old && old.w === next.w && old.h === next.h ? old : next
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

/** Dark on white with a quiet zone: a pastel code does not scan off a projector. */
export function useQrCode(url: string): string | null {
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 1024,
      color: { dark: '#2b2230', light: '#ffffff' },
    })
      .then((d) => live && setDataUrl(d))
      .catch(() => live && setDataUrl(null))
    return () => {
      live = false
    }
  }, [url])
  return dataUrl
}

/** A thin line with two small hearts, under the title. */
export function Flourish() {
  return (
    <svg className="scr-flourish" viewBox="0 0 400 24" aria-hidden>
      <path d="M10 12 H170 M230 12 H390" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path
        d="M200 19 C 186 10, 188 2, 195 3 C 198 3.5, 200 6, 200 7.5 C 200 6, 202 3.5, 205 3 C 212 2, 214 10, 200 19 Z"
        fill="currentColor"
      />
      <circle cx="178" cy="12" r="2.5" fill="currentColor" />
      <circle cx="222" cy="12" r="2.5" fill="currentColor" />
    </svg>
  )
}
