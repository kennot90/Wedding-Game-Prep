import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFitPrompt } from './fitPrompt'
import { pick, t } from '../../../shared/i18n'
import { roundNumber, type PublicQuestion, type RoundCounts } from '../../../shared/protocol'
import type { Lang, Media } from '../../../shared/quiz'

/** null once the round is over (reveal): the timer row is hidden. */
export type Countdown = { kind: 'running' | 'paused'; remainingMs: number } | null

interface Props {
  question: PublicQuestion
  lang: Lang
  index: number
  rounds: RoundCounts
  countdown: Countdown
}

export function ClueCard({ question, lang, index, rounds, countdown }: Props) {
  const promptRef = useRef<HTMLHeadingElement>(null)
  useFitPrompt(promptRef, `${question.id}:${lang}`)
  const fraction = countdown ? Math.min(countdown.remainingMs / (question.timeLimitSec * 1000), 1) : 0
  const round = roundNumber(index, rounds)
  return (
    <section className={`clue${question.practice ? ' clue--practice' : ''}`}>
      <div className="clue__meta">
        <span className="clue__round">
          {t(lang, round.practice ? 'practiceRound' : 'round', { n: round.n, total: round.of })}
        </span>
        {question.practice && <span className="clue__practice">{t(lang, 'practiceNoCount')}</span>}
        {question.maxPoints > 1000 && <span className="clue__badge">×{question.maxPoints / 1000}</span>}
        {/* Kept (hidden) after the round so the clue card, and so the map, keep their size for the reveal. */}
        <span
          className={`clue__time${countdown?.kind === 'paused' ? ' clue__time--paused' : ''}`}
          style={countdown ? undefined : { visibility: 'hidden' }}
        >
          {countdown?.kind === 'paused' ? t(lang, 'paused') : `${Math.ceil((countdown?.remainingMs ?? 0) / 1000)}s`}
        </span>
      </div>
      <div className="clue__timer" aria-hidden>
        <div className="clue__timer-fill" style={{ transform: `scaleX(${fraction})` }} />
      </div>
      {question.media && (
        <ClueMedia key={question.id} media={question.media} lang={lang} roundOver={countdown === null} />
      )}
      <h1 ref={promptRef} className="clue__prompt">
        {pick(lang, question.prompt)}
      </h1>
    </section>
  )
}

/** Quiz files may name a clue file bare ("meet.jpg"); the server serves those under /media/quiz/. */
export function clueMediaUrl(src: string): string {
  if (import.meta.env.MODE === 'pages' && src.startsWith('blob:')) return src
  return /^(\/|https?:|data:)/.test(src) ? src : `/media/quiz/${encodeURIComponent(src)}`
}

/** Phones get the server's smaller copy of a quiz photo; the full one is sized for the projector. */
export function phonePhotoUrl(src: string): string {
  const url = clueMediaUrl(src)
  return url.startsWith('/media/quiz/') ? `${url}?size=phone` : url
}

function ClueMedia({ media, lang, roundOver }: { media: Media; lang: Lang; roundOver: boolean }) {
  switch (media.type) {
    case 'image':
      return (
        <CluePhoto
          src={phonePhotoUrl(media.src)}
          alt={media.alt ? pick(lang, media.alt) : ''}
          lang={lang}
          roundOver={roundOver}
        />
      )
    case 'video':
      return (
        <video
          className="clue__media"
          src={clueMediaUrl(media.src)}
          poster={media.poster && clueMediaUrl(media.poster)}
          controls
          playsInline
          muted
        />
      )
    default: {
      const _exhaustive: never = media
      return _exhaustive
    }
  }
}

/**
 * The whole photo fits the card (a tall photo is not cropped to a strip), and a tap shows it full-screen.
 * The full-screen view closes by itself when the round ends, so the guest sees their result; they can
 * open it again during the reveal.
 */
function CluePhoto({ src, alt, lang, roundOver }: { src: string; alt: string; lang: Lang; roundOver: boolean }) {
  const [zoomed, setZoomed] = useState(false)
  useEffect(() => {
    if (roundOver) setZoomed(false)
  }, [roundOver])
  return (
    <>
      <button type="button" className="clue__photo" onClick={() => setZoomed(true)} aria-label={t(lang, 'zoomPhoto')}>
        <img className="clue__media" src={src} alt={alt} />
        <span className="clue__zoom" aria-hidden>
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path
              d="M10.5 4a6.5 6.5 0 1 0 4 11.6l4.2 4.2 1.4-1.4-4.2-4.2A6.5 6.5 0 0 0 10.5 4Zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Zm-1 2v1.5H8v2h1.5V13h2v-1.5H13v-2h-1.5V8h-2Z"
              fill="currentColor"
            />
          </svg>
        </span>
      </button>
      {/* On <body>: inside the round layout the map, its controls and the action bar would sit on top. */}
      {zoomed &&
        createPortal(
          <div
            className="photo-zoom"
            role="dialog"
            aria-modal="true"
            aria-label={t(lang, 'zoomPhoto')}
            onClick={() => setZoomed(false)}
            onKeyDown={(e) => e.key === 'Escape' && setZoomed(false)}
          >
            <img src={src} alt={alt} />
            <button type="button" className="photo-zoom__close" autoFocus>
              {t(lang, 'closePhoto')}
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
