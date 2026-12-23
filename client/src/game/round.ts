import {
  isPlaceRevealed,
  podiumDone,
  PRIZE_RANKS,
  type Ack,
  type Answer,
  type LeaderRow,
  type PlayerId,
  type PrizeRank,
} from '../../../shared/protocol'
import type { RoundResult } from '../../../shared/scoring'

// The phone's own view of one question: the pin or choice it is holding, and whether it has submitted.
// The server stays authoritative: `mine` from each snapshot overrides local state once it says locked.

export type Mine = { answer: Answer; locked: boolean } | null

/**
 * The phone's side of a submit. `held`: the server could not take it yet (unreachable, or paused), so the pick
 * is kept and sent again.
 * `sent`: ack ok, waiting for the snapshot to agree. `attempt` tells a late ack from an old try apart.
 */
export type SubmitState =
  | { kind: 'idle' }
  | { kind: 'sending'; attempt: number }
  | { kind: 'held'; attempt: number }
  | { kind: 'sent' }

export interface RoundLocal {
  draft: Answer | null
  submit: SubmitState
  attempts: number
  lastMine: Mine
}

/** `retry`: not taken yet but worth sending again. `rejected`: the server said no (late, invalid), so the guest may pick again. */
export type SubmitOutcome = 'ok' | 'rejected' | 'retry'

/**
 * Reads the submit ack. `locked` means an earlier attempt whose ack was lost got through. `not-joined` is a
 * submit that raced ahead of the rejoin after a reconnect. `paused`: the host paused mid-tap; the pick waits.
 */
export function submitOutcome(timedOut: boolean, res: Ack | undefined): SubmitOutcome {
  if (timedOut || !res) return 'retry'
  if (res.ok || res.error === 'locked') return 'ok'
  return res.error === 'not-joined' || res.error === 'paused' ? 'retry' : 'rejected'
}

export type RoundEvent =
  | { type: 'snapshot'; mine: Mine }
  | { type: 'draft'; answer: Answer }
  /** Confirm on a map, or the single tap on a choice. Carries the answer so it never reads stale state. */
  | { type: 'lock'; answer: Answer }
  | { type: 'submit-ack'; attempt: number; outcome: SubmitOutcome }
  | { type: 'retry' }

const IDLE: SubmitState = { kind: 'idle' }

/** Seeded once per question from the snapshot, so a refresh restores the pin or lock. */
export function initialRound(mine: Mine): RoundLocal {
  return { draft: mine?.answer ?? null, submit: IDLE, attempts: 0, lastMine: mine }
}

export function roundReducer(state: RoundLocal, event: RoundEvent): RoundLocal {
  switch (event.type) {
    case 'snapshot': {
      // The host's "redo" keeps the question but clears every answer: drop ours too.
      if (event.mine === null && state.lastMine !== null) return { ...initialRound(null), attempts: state.attempts }
      return { ...state, submit: afterSnapshot(state.submit, event.mine), lastMine: event.mine }
    }
    case 'draft':
      return isLocked(state) ? state : { ...state, draft: event.answer }
    case 'lock': {
      if (isLocked(state)) return state
      const attempt = state.attempts + 1
      return { ...state, draft: event.answer, submit: { kind: 'sending', attempt }, attempts: attempt }
    }
    case 'submit-ack':
      if (state.submit.kind !== 'sending' || state.submit.attempt !== event.attempt) return state
      return { ...state, submit: afterAck(event.outcome, event.attempt) }
    case 'retry': {
      if (state.submit.kind !== 'held') return state
      const attempt = state.attempts + 1
      return { ...state, submit: { kind: 'sending', attempt }, attempts: attempt }
    }
    default: {
      const _exhaustive: never = event
      return _exhaustive
    }
  }
}

function afterAck(outcome: SubmitOutcome, attempt: number): SubmitState {
  switch (outcome) {
    case 'ok':
      return { kind: 'sent' }
    case 'rejected':
      return IDLE
    case 'retry':
      return { kind: 'held', attempt }
    default: {
      const _exhaustive: never = outcome
      return _exhaustive
    }
  }
}

function afterSnapshot(submit: SubmitState, mine: Mine): SubmitState {
  // A held pick the server turns out to have locked needs no more retries.
  if (submit.kind === 'held' && mine?.locked) return { kind: 'sent' }
  // Snapshots before the server handled our submit arrive before the ack, so only 'sent' can be contradicted.
  if (submit.kind === 'sent' && !mine?.locked) return IDLE
  return submit
}

export function isLocked(state: RoundLocal): boolean {
  return state.submit.kind !== 'idle' || state.lastMine?.locked === true
}

/** Once locked, show what the server holds; before that, the phone's own pin wins over echoes of older drafts. */
export function shownAnswer(state: RoundLocal): Answer | null {
  if (state.lastMine?.locked) return state.lastMine.answer
  return state.draft ?? state.lastMine?.answer ?? null
}

/** How the reveal reads for this guest. `skipped` covers no pin, no tap, and joining too late to answer. */
export type RevealSummary =
  | { kind: 'skipped' }
  | { kind: 'distance'; km: number; points: number }
  | { kind: 'right'; points: number }
  | { kind: 'wrong' }

export function revealSummary(result: RoundResult | null): RevealSummary {
  if (!result) return { kind: 'skipped' }
  switch (result.kind) {
    case 'map':
      return result.distanceKm === null
        ? { kind: 'skipped' }
        : { kind: 'distance', km: result.distanceKm, points: result.points }
    case 'choice':
      if (result.choice === null) return { kind: 'skipped' }
      return result.correct ? { kind: 'right', points: result.points } : { kind: 'wrong' }
    default: {
      const _exhaustive: never = result
      return _exhaustive
    }
  }
}

/** 'good' gets the green pill. A miss or a wrong choice must not look like a win; a skip is called out. */
export function resultTone(summary: RevealSummary): 'good' | 'none' | 'skipped' {
  switch (summary.kind) {
    case 'skipped':
      return 'skipped'
    case 'distance':
      return summary.points > 0 ? 'good' : 'none'
    case 'right':
      return summary.points > 0 ? 'good' : 'none'
    case 'wrong':
      return 'none'
    default: {
      const _exhaustive: never = summary
      return _exhaustive
    }
  }
}

/**
 * One option on a revealed choice round. The answer and the guest's own pick are tagged separately,
 * so the green answer never looks like something the game picked for a guest who skipped.
 */
export type RevealedOption = 'picked-right' | 'answer' | 'picked-wrong' | 'other'

export function revealedOption(index: number, correctIndex: number, choice: number | null): RevealedOption {
  if (index === correctIndex) return index === choice ? 'picked-right' : 'answer'
  return index === choice ? 'picked-wrong' : 'other'
}

/** One prize place on the podium. `empty`: revealed, but fewer guests played than there are prizes. */
export type PodiumPlace =
  | { kind: 'coming'; rank: PrizeRank }
  | { kind: 'empty'; rank: PrizeRank }
  | { kind: 'won'; rank: PrizeRank; row: LeaderRow }

export function podiumPlace(top: LeaderRow[], rank: PrizeRank, revealed: number): PodiumPlace {
  if (!isPlaceRevealed(rank, revealed)) return { kind: 'coming', rank }
  const row = top.find((r) => r.rank === rank)
  return row ? { kind: 'won', rank, row } : { kind: 'empty', rank }
}

/** Every prize place, 1st first. */
export function podiumPlaces(top: LeaderRow[], revealed: number): PodiumPlace[] {
  return PRIZE_RANKS.map((rank) => podiumPlace(top, rank, revealed))
}

/** The place this guest won, once it is revealed; null if not (yet). */
export function myPrize(places: PodiumPlace[], me: PlayerId): PrizeRank | null {
  return places.find((p) => p.kind === 'won' && p.row.playerId === me)?.rank ?? null
}

/** My final rank waits for the last place, so its presence or absence never hints at who won. */
export function showMyFinalRank(myRank: number | null, revealed: number): boolean {
  return myRank !== null && podiumDone(revealed)
}

/**
 * What a round component shows. `solution` is the answer, present only after the reveal,
 * so the question phase has nothing secret to render even by mistake.
 */
export type WaitingReason = 'sending' | 'locked' | 'paused' | 'time-up'

export type RoundPhase<Solution> =
  | { kind: 'answering'; canConfirm: boolean }
  | { kind: 'waiting'; why: WaitingReason }
  | { kind: 'revealed'; solution: Solution; result: RoundResult | null }
