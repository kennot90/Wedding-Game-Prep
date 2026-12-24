import { useQuizLanguages } from '../../lang'
import { pick } from '../../../../shared/i18n'
import { useEffect, useRef, useState } from 'react'
import type { PublicQuestion, ScreenSnapshot, Timer } from '../../../../shared/protocol'
import type { Media } from '../../../../shared/quiz'
import { clueMediaUrl } from '../../game/ClueCard'
import { remainingMs, useNow } from '../../live/socket'
import { Bi, BiText } from './Bi'
import { RoundPill } from './RoundPill'
import { countdown } from './logic'
import { useFitText } from './useFitText'
import './question.css'

const LETTERS = ['A', 'B', 'C', 'D']

interface Props {
  snap: ScreenSnapshot
  index: number
  question: PublicQuestion
  timer: Timer
  answered: number
  offset: number
}

export function QuestionView({ snap, index, question, timer, answered, offset }: Props) {
  const paused = timer.kind === 'paused'
  const now = useNow(!paused)
  const { seconds, fraction } = countdown(remainingMs(timer, offset, now), question.timeLimitSec)
  const media = question.media
  const layout = media ? 'media' : question.kind
  const mainRef = useRef<HTMLDivElement>(null)
  useFitText(mainRef, question.id)

  return (
    <div className={`scr-question scr-question--${layout}`}>
      <header className="scr-bar">
        <RoundPill index={index} rounds={snap.rounds} />
        {question.maxPoints > 1000 && (
          <span className="scr-bonus">
            <Bi k="points" vars={{ points: question.maxPoints }} layout="inline" />
          </span>
        )}
        <div className="scr-answered">
          <span className="scr-answered__num">
            {answered}
            <small> / {snap.players}</small>
          </span>
          <Bi k="answered" />
        </div>
      </header>

      <div className="scr-question__body">
        {media && <ClueMedia key={question.id} media={media} />}
        <div ref={mainRef} className="scr-question__main">
          <BiText text={question.prompt} className="scr-prompt" />
          <CountdownRing seconds={seconds} fraction={fraction} paused={paused} />
          {question.kind === 'map' ? (
            <Bi k="dropPin" className="scr-hint" layout="inline" />
          ) : (
            <ol className="scr-options">
              {question.options.map((option, i) => (
                <li key={i} className={`scr-option scr-option--${i}`}>
                  <span className="scr-option__letter">{LETTERS[i]}</span>
                  <BiText text={option} />
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {paused && (
        <div className="scr-paused">
          <div className="scr-paused__card">
            <span className="scr-paused__icon" aria-hidden />
            <Bi k="paused" className="scr-paused__title" />
            <Bi k="pausedHint" className="scr-paused__hint" layout="inline" />
          </div>
        </div>
      )}
    </div>
  )
}

const RING_R = 44
const RING_C = 2 * Math.PI * RING_R

function CountdownRing({ seconds, fraction, paused }: { seconds: number; fraction: number; paused: boolean }) {
  const state = paused ? 'paused' : seconds <= 5 ? 'urgent' : 'running'
  return (
    <div className={`scr-ring scr-ring--${state}`} role="timer" aria-label={`${seconds} seconds`}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle className="scr-ring__track" cx="50" cy="50" r={RING_R} />
        <circle
          className="scr-ring__fill"
          cx="50"
          cy="50"
          r={RING_R}
          strokeDasharray={RING_C}
          strokeDashoffset={RING_C * (1 - fraction)}
        />
      </svg>
      <span key={seconds <= 5 ? seconds : 'steady'} className="scr-ring__num">
        {seconds}
      </span>
    </div>
  )
}

/**
 * Video tries to play with sound. Browsers refuse unmuted autoplay until someone has clicked the page,
 * so it falls back to muted and a click anywhere turns the sound on.
 */
function ClueMedia({ media }: { media: Media }) {
  const [first] = useQuizLanguages()
  switch (media.type) {
    case 'image':
      return (
        <figure className="scr-media">
          <img src={clueMediaUrl(media.src)} alt={media.alt ? pick(first, media.alt) : ''} />
        </figure>
      )
    case 'video':
      return <ClueVideo src={clueMediaUrl(media.src)} poster={media.poster && clueMediaUrl(media.poster)} />
    default: {
      const _exhaustive: never = media
      return _exhaustive
    }
  }
}

function ClueVideo({ src, poster }: { src: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [needsClick, setNeedsClick] = useState(false)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.muted = false
    video.play().catch(() => {
      video.muted = true
      setNeedsClick(true)
      void video.play().catch(() => {})
    })
  }, [src])

  useEffect(() => {
    if (!needsClick) return
    const unmute = () => {
      const video = ref.current
      if (video) {
        video.muted = false
        void video.play().catch(() => {})
      }
      setNeedsClick(false)
    }
    window.addEventListener('pointerdown', unmute, { once: true })
    window.addEventListener('keydown', unmute, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unmute)
      window.removeEventListener('keydown', unmute)
    }
  }, [needsClick])

  return (
    <figure className="scr-media">
      <video ref={ref} src={src} poster={poster} playsInline preload="auto" />
      {needsClick && <Bi k="soundHint" className="scr-media__hint" layout="inline" />}
    </figure>
  )
}
