import { useQuizLanguages } from '../../lang'
import { useEffect, useRef } from 'react'
import { pick, formatKm } from '../../../../shared/i18n'
import type { RevealPin, RoundCounts } from '../../../../shared/protocol'
import { CHOICE_LABELS, type ChoiceQuestion, type MapQuestion } from '../../../../shared/quiz'
import { showRevealMap } from '../../maps/revealMap'
import { Bi, BiText } from './Bi'
import { RoundPill } from './RoundPill'
import { choiceBars, closeUpPoints, fitPoints, rankPins, topPins } from './logic'
import { st } from './strings'
import { useFitText } from './useFitText'
import './reveal.css'
import './markers.css'

interface MapRevealProps {
  index: number
  rounds: RoundCounts
  question: MapQuestion
  pins: RevealPin[]
}

export function MapReveal({ index, rounds, question, pins }: MapRevealProps) {
  const [first, second] = useQuizLanguages()
  const mapRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const promptRef = useRef<HTMLDivElement>(null)
  const ranked = rankPins(pins, question.answer)
  const top = topPins(ranked)
  const topRank = (playerId: string) => top.findIndex((p) => p.playerId === playerId) + 1 || null
  useFitText(promptRef, question.id)

  useEffect(() => {
    let destroy: (() => void) | undefined
    let live = true
    // The overlay cards are measured once fonts have loaded and the prompt has been fitted.
    void document.fonts.ready.then(() => {
      const el = mapRef.current
      const header = headerRef.current
      if (!live || !el || !header) return
      const unit = Math.min(window.innerWidth / 1920, window.innerHeight / 1080)
      const margin = 40 * unit
      const panel = panelRef.current?.getBoundingClientRect()
      destroy = showRevealMap(el, {
        lang: first,
        unit,
        answer: question.answer,
        answerTitle: `${st(first, 'answer')} · ${st(second, 'answer')}`,
        answerLines: [pick(first, question.answerLabel), pick(second, question.answerLabel)],
        pins: ranked.map((p) => ({ guess: p.guess, rank: topRank(p.playerId) })),
        close: closeUpPoints(top, question.answer, top.length),
        // The winners stay in view even if one sits further out than the outlier cut.
        wide: [...fitPoints(ranked, question.answer), ...closeUpPoints(top, question.answer, top.length)],
        covered: {
          top: header.getBoundingClientRect().bottom + margin,
          right: panel ? window.innerWidth - panel.left + margin : margin,
          bottom: margin,
          left: margin,
        },
      })
    })
    return () => {
      live = false
      destroy?.()
    }
    // One map per round. A snapshot for the same round carries the same pins.
  }, [question.id, first, second])

  return (
    <div className="scr-reveal-map">
      <div ref={mapRef} className="scr-reveal-map__map" />
      <div className="scr-reveal-map__cards">
        <header ref={headerRef} className="scr-reveal-map__head">
          <RoundPill index={index} rounds={rounds} />
          <div ref={promptRef} className="scr-reveal-map__prompt">
            <BiText text={question.prompt} />
          </div>
          <span className="scr-reveal-map__count">
            {pins.length === 0 ? (
              <Bi k="noPins" layout="inline" />
            ) : pins.length === 1 ? (
              <Bi k="onePin" layout="inline" />
            ) : (
              <Bi k="pins" vars={{ n: pins.length }} layout="inline" />
            )}
          </span>
        </header>
        {top.length > 0 && (
          <aside ref={panelRef} className="scr-closest">
            <Bi k="closest" className="scr-closest__title" />
            <ol>
              {top.map((pin, i) => (
                <li key={pin.playerId} className="scr-closest__row" style={{ animationDelay: `${1.6 + 0.3 * i}s` }}>
                  <span className="scr-closest__rank">{i + 1}</span>
                  <span className="scr-closest__name">{pin.name}</span>
                  <span className="scr-closest__km">
                    {formatKm(pin.km)} · +{pin.points.toLocaleString('en')}
                  </span>
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </div>
  )
}

interface ChoiceRevealProps {
  index: number
  rounds: RoundCounts
  question: ChoiceQuestion
  choiceCounts: number[]
}

export function ChoiceReveal({ index, rounds, question, choiceCounts }: ChoiceRevealProps) {
  const bars = choiceBars(choiceCounts, question.options.length)
  const promptRef = useRef<HTMLDivElement>(null)
  useFitText(promptRef, question.id)
  return (
    <div className="scr-reveal-choice">
      <header className="scr-bar">
        <RoundPill index={index} rounds={rounds} />
      </header>
      <div ref={promptRef} className="scr-prompt--reveal">
        <BiText text={question.prompt} className="scr-prompt" />
      </div>
      <ol className="scr-results">
        {question.options.map((option, i) => {
          const bar = bars[i]!
          const correct = i === question.correctIndex
          return (
            <li
              key={i}
              className={`scr-result scr-option--${i} ${correct ? 'scr-result--correct' : ''}`}
              style={{ animationDelay: `${0.15 * i}s` }}
            >
              <span className="scr-option__letter">{correct ? '✓' : CHOICE_LABELS[i]}</span>
              <BiText text={option} className="scr-result__text" />
              <span className="scr-result__track">
                <span
                  className="scr-result__fill"
                  style={{ width: `${bar.fraction * 100}%`, animationDelay: `${0.4 + 0.15 * i}s` }}
                />
              </span>
              <span className="scr-result__count">
                {bar.count}
                <small>{bar.percent}%</small>
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
