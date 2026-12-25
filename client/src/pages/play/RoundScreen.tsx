import { useEffect, useReducer, useRef, useState } from 'react'
import type { Answer, PlayerStage, RoundCounts } from '../../../../shared/protocol'
import type { Lang } from '../../../../shared/quiz'
import { ChoiceRound } from '../../game/ChoiceRound'
import { ClueCard, type Countdown } from '../../game/ClueCard'
import { MapRound } from '../../game/MapRound'
import { initialRound, isLocked, roundReducer, shownAnswer, type RoundLocal, type RoundPhase } from '../../game/round'
import { createThrottle } from '../../game/throttle'
import { useMapProvider } from '../../maps/useMapProvider'
import { remainingMs, useNow } from '../../live/socket'
import type { GuestActions } from './useGuestSession'

const DRAFT_INTERVAL_MS = 300
/** After a lost submit, wait a moment so the rejoin on reconnect reaches the server first. */
const RETRY_DELAY_MS = 1000

export type RoundStage = Extract<PlayerStage, { name: 'question' } | { name: 'reveal' }>

interface Props {
  /** The question stage and then the reveal of the same question, so the map stays mounted between them. */
  stage: RoundStage
  rounds: RoundCounts
  offsetMs: number
  lang: Lang
  connected: boolean
  actions: GuestActions
}

export function RoundScreen({ stage, rounds, offsetMs, lang, connected, actions }: Props) {
  const questionId = stage.question.id
  const mapProvider = useMapProvider(lang)
  const [local, dispatch] = useReducer(roundReducer, stage.name === 'question' ? stage.mine : null, initialRound)

  // Each snapshot is a new stage object, so this runs once per snapshot from the server.
  useEffect(() => {
    if (stage.name === 'question') dispatch({ type: 'snapshot', mine: stage.mine })
  }, [stage])

  const actionsRef = useRef(actions)
  actionsRef.current = actions
  const [drafts] = useState(() =>
    createThrottle((answer: Answer) => actionsRef.current.draft({ questionId, answer }), DRAFT_INTERVAL_MS),
  )
  useEffect(() => () => drafts.cancel(), [drafts])

  const running = stage.name === 'question' && stage.timer.kind === 'running'
  const now = useNow(running)
  const countdown: Countdown =
    stage.name === 'question' ? { kind: stage.timer.kind, remainingMs: remainingMs(stage.timer, offsetMs, now) } : null

  const phase = openPhase(local, countdown, connected)

  // Drafts are dropped while offline, so after a reconnect the server may hold an older pin: send ours again.
  const answering = phase.kind === 'answering'
  useEffect(() => {
    if (connected && answering && local.draft) drafts.push(local.draft)
  }, [connected])

  // Each new 'sending' state is one attempt; the reducer drops a double tap, so this sends once per attempt.
  // The draft goes first on every attempt, so the server can still score the pick if this submit is lost.
  const submit = local.submit
  const pending = submit.kind === 'sending' ? { attempt: submit.attempt, answer: local.draft } : null
  useEffect(() => {
    if (!pending?.answer) return
    const { attempt, answer } = pending
    actionsRef.current.draft({ questionId, answer })
    actionsRef.current
      .submit({ questionId, answer })
      .then((outcome) => dispatch({ type: 'submit-ack', attempt, outcome }))
  }, [pending?.attempt])

  // A held pick is sent again once the phone is back online and the clock is running.
  const ticking = stage.name === 'question' && stage.timer.kind === 'running'
  useEffect(() => {
    if (!ticking || submit.kind !== 'held' || !connected) return
    const retry = setTimeout(() => dispatch({ type: 'retry' }), RETRY_DELAY_MS)
    return () => clearTimeout(retry)
  }, [ticking, submit, connected])

  function pickAnswer(answer: Answer) {
    if (phase.kind !== 'answering') return
    dispatch({ type: 'draft', answer })
    drafts.push(answer)
  }

  function lockIn(answer: Answer) {
    if (phase.kind !== 'answering') return
    drafts.cancel()
    dispatch({ type: 'lock', answer })
  }

  const answer = shownAnswer(local)
  return (
    <div className={`round round--${stage.question.kind}`}>
      <ClueCard question={stage.question} lang={lang} index={stage.index} rounds={rounds} countdown={countdown} />
      {roundBody()}
    </div>
  )

  function roundBody() {
    if (stage.name === 'reveal') {
      const q = stage.question
      const result = stage.result
      switch (q.kind) {
        case 'map':
          return (
            <MapRound
              question={q}
              provider={mapProvider}
              lang={lang}
              guess={result?.kind === 'map' ? result.guess : null}
              phase={{ kind: 'revealed', solution: { answer: q.answer, label: q.answerLabel }, result }}
              onPick={() => {}}
              onConfirm={() => {}}
            />
          )
        case 'choice':
          return (
            <ChoiceRound
              question={q}
              lang={lang}
              choice={result?.kind === 'choice' ? result.choice : null}
              phase={{ kind: 'revealed', solution: { correctIndex: q.correctIndex }, result }}
              onPick={() => {}}
            />
          )
        default: {
          const _exhaustive: never = q
          return _exhaustive
        }
      }
    }
    const q = stage.question
    switch (q.kind) {
      case 'map':
        return (
          <MapRound
            question={q}
            provider={mapProvider}
            lang={lang}
            guess={answer?.kind === 'map' ? answer.guess : null}
            phase={phase}
            onPick={(guess) => pickAnswer({ kind: 'map', guess })}
            onConfirm={() => answer && lockIn(answer)}
          />
        )
      case 'choice':
        return (
          <ChoiceRound
            question={q}
            lang={lang}
            choice={answer?.kind === 'choice' ? answer.choice : null}
            phase={phase}
            onPick={(choice) => lockIn({ kind: 'choice', choice })}
          />
        )
      default: {
        const _exhaustive: never = q
        return _exhaustive
      }
    }
  }
}

/** The phone never ends a round itself: at zero it stops input and waits for the server's reveal. */
function openPhase(local: RoundLocal, countdown: Countdown, connected: boolean): RoundPhase<never> {
  if (local.submit.kind === 'sending') return { kind: 'waiting', why: 'sending' }
  if (local.submit.kind === 'held') return { kind: 'waiting', why: countdown?.kind === 'paused' ? 'paused' : 'sending' }
  if (isLocked(local)) return { kind: 'waiting', why: 'locked' }
  // The server refuses answers while the host has paused.
  if (countdown?.kind === 'paused') return { kind: 'waiting', why: 'paused' }
  if (countdown?.kind === 'running' && countdown.remainingMs === 0) return { kind: 'waiting', why: 'time-up' }
  return { kind: 'answering', canConfirm: connected }
}
