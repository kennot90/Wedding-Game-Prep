import { useEffect } from 'react'
import type { MapProvider } from '../maps/provider'
import { pick, t } from '../../../shared/i18n'
import type { PublicMapQuestion } from '../../../shared/protocol'
import type { I18nText, Lang, LatLng } from '../../../shared/quiz'
import { ResultBar } from './ResultBar'
import type { RoundPhase } from './round'
import { SearchBox } from './SearchBox'
import { usePinMap } from './usePinMap'
import { WaitingNote } from './WaitingNote'

export type MapSolution = { answer: LatLng; label: I18nText }

interface Props {
  question: PublicMapQuestion
  provider: MapProvider | null
  lang: Lang
  /** The pin to show: the phone's draft while answering, the server's record once locked or revealed. */
  guess: LatLng | null
  phase: RoundPhase<MapSolution>
  onPick: (guess: LatLng) => void
  onConfirm: () => void
}

const SEARCH_RESULT_ZOOM = 15

export function MapRound({ question, provider, lang, guess, phase, onPick, onConfirm }: Props) {
  const answering = phase.kind === 'answering'
  const { ref, state } = usePinMap({
    provider,
    lang,
    center: question.view.center,
    zoom: question.view.zoom,
    onPick: (p) => answering && onPick(p),
  })
  const view = state.status === 'ready' ? state.view : null

  // Keyed on numbers, not objects: every snapshot is a new object, and the map rebuilds on a language change.
  useEffect(() => view?.setGuess(guess), [view, guess?.lat, guess?.lng])
  useEffect(() => view?.setEditable(answering), [view, answering])
  const guides = question.guides.map((g) => ({ lat: g.lat, label: pick(lang, g.label) }))
  useEffect(() => view?.setGuides(guides), [view, JSON.stringify(guides)])

  const solution = phase.kind === 'revealed' ? phase.solution.answer : null
  const resultGuess = phase.kind === 'revealed' && phase.result?.kind === 'map' ? phase.result.guess : null
  useEffect(() => {
    if (view && solution) view.reveal({ answer: solution, guess: resultGuess })
  }, [view, solution?.lat, solution?.lng, resultGuess?.lat, resultGuess?.lng])

  return (
    <>
      <div className="map-area">
        <div ref={ref} className="map" />
        {state.status === 'error' && (
          <div className="map__error">
            {t(lang, 'mapUnavailable')}
            <small>{state.message}</small>
          </div>
        )}
        {answering && provider && (
          <SearchBox
            provider={provider}
            lang={lang}
            near={question.view.center}
            onLocate={(p) => {
              onPick(p)
              view?.focus(p, SEARCH_RESULT_ZOOM)
            }}
          />
        )}
      </div>
      <footer className="action-bar">
        <MapFooter question={question} phase={phase} lang={lang} hasGuess={guess !== null} onConfirm={onConfirm} />
      </footer>
    </>
  )
}

function MapFooter({
  question,
  phase,
  lang,
  hasGuess,
  onConfirm,
}: {
  question: PublicMapQuestion
  phase: RoundPhase<MapSolution>
  lang: Lang
  hasGuess: boolean
  onConfirm: () => void
}) {
  switch (phase.kind) {
    case 'answering':
      return (
        <button
          type="button"
          className="button button--primary"
          disabled={!hasGuess || !phase.canConfirm}
          onClick={onConfirm}
        >
          {t(lang, hasGuess ? 'confirm' : 'tapToPin')}
        </button>
      )
    case 'waiting':
      return (
        <>
          <p className="action-bar__hint">{t(lang, 'watchScreen')}</p>
          <WaitingNote why={phase.why} lang={lang} />
        </>
      )
    case 'revealed':
      return (
        <ResultBar result={phase.result} answerLabel={phase.solution.label} practice={question.practice} lang={lang} />
      )
    default: {
      const _exhaustive: never = phase
      return _exhaustive
    }
  }
}
