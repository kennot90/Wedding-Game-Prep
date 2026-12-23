import {
  breakFollows,
  PRIZE_PLACES,
  PRIZE_RANKS,
  roundNumber,
  stageKey,
  welcomeAllowed,
  type AdminCommand,
  type AdminPlayerRow,
  type AdminSnapshot,
  type PrizeRank,
  type RoundCounts,
  type ScreenMode,
  type Timer,
} from '../../../../shared/protocol'
import { remainingMs } from '../../live/socket'
import { fmt, s } from './strings'

// What the host can do in each phase. Pure, so the mapping is tested without a browser.

export type Stage = AdminSnapshot['stage']
type Status = Pick<AdminSnapshot, 'stage' | 'rounds' | 'players' | 'connected' | 'auto'>

export interface Confirm {
  title: string
  body: string
  ok: string
  danger: boolean
}

export type PrimaryAction =
  | { kind: 'command'; command: AdminCommand; label: string; hint: string; confirm: Confirm | null }
  | { kind: 'none'; label: string; hint: string }

export interface SideAction {
  command: AdminCommand
  label: string
  confirm: Confirm | null
}

export function primaryAction({ stage, rounds, players, connected, auto }: Status): PrimaryAction {
  const total = rounds.practice + rounds.scored
  switch (stage.name) {
    case 'lobby':
      return {
        kind: 'command',
        command: { type: 'start' },
        label: s.startGame,
        hint: s.hintLobby,
        confirm:
          players === 0
            ? {
                title: s.confirmStartEmptyTitle,
                body: s.confirmStartEmptyBody,
                ok: s.confirmStartEmptyOk,
                danger: false,
              }
            : null,
      }
    case 'question': {
      const waiting = Math.max(connected - stage.answered, 0)
      return {
        kind: 'command',
        command: { type: 'next', from: stageKey(stage) },
        label: s.endQuestion,
        hint: stage.timer.kind === 'paused' ? s.hintPaused : s.hintQuestion,
        confirm:
          waiting > 0
            ? {
                title: s.confirmEndQuestionTitle,
                body: fmt(s.confirmEndQuestionBody, { n: waiting }),
                ok: s.confirmEndQuestionOk,
                danger: true,
              }
            : null,
      }
    }
    case 'reveal': {
      // The server goes straight to the podium after the last question.
      const last = stage.index >= total - 1
      return {
        kind: 'command',
        command: { type: 'next', from: stageKey(stage) },
        label: last ? s.finalPodium : s.showLeaderboard,
        hint: last ? s.hintLeaderboardLast : s.hintReveal,
        confirm: null,
      }
    }
    case 'leaderboard': {
      const last = stage.index >= total - 1
      const practiceOver = stage.index === rounds.practice - 1
      const photoBreak = breakFollows(stage.index, rounds, auto.breakAfter)
      return {
        kind: 'command',
        command: { type: 'next', from: stageKey(stage) },
        label: last ? s.finalPodium : photoBreak ? s.startBreak : s.nextQuestion,
        hint: last ? s.hintLeaderboardLast : practiceOver ? s.hintPracticeOver : s.hintLeaderboard,
        confirm: null,
      }
    }
    case 'break':
      return {
        kind: 'command',
        command: { type: 'next', from: stageKey(stage) },
        label: s.nextQuestion,
        hint: s.hintBreak,
        confirm: null,
      }
    case 'podium': {
      const place = nextPrizePlace(stage.revealed)
      if (place === null) return { kind: 'none', label: s.gameOver, hint: s.hintDone }
      return {
        kind: 'command',
        command: { type: 'next', from: stageKey(stage) },
        label: REVEAL_LABEL[place],
        hint: fmt(s.hintPodium, { n: stage.revealed, total: PRIZE_PLACES }),
        confirm: null,
      }
    }
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

/** Pause or resume: a live question's timer, or the auto-run wait between questions. */
export function timerAction(stage: Stage, autoStep: Timer | null): SideAction | null {
  const clock = stage.name === 'question' ? stage.timer : autoStep
  if (clock === null) return null
  const question = stage.name === 'question'
  return clock.kind === 'running'
    ? { command: { type: 'pause' }, label: question ? s.pause : s.pauseAuto, confirm: null }
    : { command: { type: 'resume' }, label: question ? s.resume : s.resumeAuto, confirm: null }
}

const redo: SideAction = {
  command: { type: 'redo' },
  label: s.redo,
  confirm: { title: s.confirmRedoTitle, body: s.confirmRedoBody, ok: s.confirmRedoOk, danger: true },
}
const REVEAL_LABEL: Record<PrizeRank, string> = {
  1: s.revealPlace1,
  2: s.revealPlace2,
  3: s.revealPlace3,
  4: s.revealPlace4,
  5: s.revealPlace5,
}

/** The place the next podium step reveals, counting up from the last prize; null once all are out. */
function nextPrizePlace(revealed: number): PrizeRank | null {
  return PRIZE_RANKS.find((rank) => rank === PRIZE_PLACES - revealed) ?? null
}

const endGame: SideAction = {
  command: { type: 'end' },
  label: s.endGame,
  confirm: { title: s.confirmEndGameTitle, body: s.confirmEndGameBody, ok: s.confirmEndGameOk, danger: true },
}
const reset: SideAction = {
  command: { type: 'reset' },
  label: s.reset,
  confirm: { title: s.confirmResetTitle, body: s.confirmResetBody, ok: s.confirmResetOk, danger: true },
}

/** In the lobby, a reset just clears names left by phones that went away (test runs, guests who left). */
const clearPlayers: SideAction = {
  command: { type: 'reset' },
  label: s.clearPlayers,
  confirm: { title: s.confirmClearTitle, body: s.confirmClearBody, ok: s.confirmClearOk, danger: true },
}

/** Rarely needed, destructive actions. Every one asks first. */
export function secondaryActions(stage: Stage, rounds: RoundCounts): SideAction[] {
  // The server refuses to end during practice: a podium of warm-up rounds would crown everyone with 0.
  const end = 'index' in stage && roundNumber(stage.index, rounds).practice ? [] : [endGame]
  switch (stage.name) {
    case 'lobby':
      return [clearPlayers]
    case 'question':
    case 'reveal':
      return [redo, ...end, reset]
    case 'leaderboard':
    case 'break':
      return [...end, reset]
    case 'podium':
      return [reset]
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

export function kickConfirm(name: string): Confirm {
  return {
    title: fmt(s.confirmKickTitle, { name }),
    body: fmt(s.confirmKickBody, { name }),
    ok: s.confirmKickOk,
    danger: true,
  }
}

export type PhaseTone = 'lobby' | 'live' | 'paused' | 'reveal' | 'board' | 'break' | 'podium'

export function phaseOf(stage: Stage, autoStep: Timer | null): { label: string; tone: PhaseTone } {
  if (stage.name !== 'question' && autoStep?.kind === 'paused') return { label: s.phasePaused, tone: 'paused' }
  switch (stage.name) {
    case 'lobby':
      return { label: s.phaseLobby, tone: 'lobby' }
    case 'question':
      return stage.timer.kind === 'paused'
        ? { label: s.phasePaused, tone: 'paused' }
        : { label: s.phaseQuestion, tone: 'live' }
    case 'reveal':
      return { label: s.phaseReveal, tone: 'reveal' }
    case 'leaderboard':
      return { label: s.phaseLeaderboard, tone: 'board' }
    case 'break':
      return { label: s.phaseBreak, tone: 'break' }
    case 'podium':
      return { label: s.phasePodium, tone: 'podium' }
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

/** "Practice 1 of 2" during the warm-ups, then "Q3" counting scored rounds only. */
export function roundText(index: number, rounds: RoundCounts): string {
  const round = roundNumber(index, rounds)
  return round.practice ? fmt(s.practiceOf, { n: round.n, total: round.of }) : fmt(s.previewRound, { n: round.n })
}

/** The header's round box. During the warm-ups its title says "Practice", so the value stays short on a phone. */
export function roundStat(stage: Stage, rounds: RoundCounts): { label: string; value: string } {
  switch (stage.name) {
    case 'lobby':
      return { label: s.round, value: s.notStarted }
    case 'question':
    case 'reveal':
    case 'leaderboard':
    case 'break': {
      const round = roundNumber(stage.index, rounds)
      return {
        label: round.practice ? s.practiceStat : s.round,
        value: fmt(s.roundOf, { n: round.n, total: round.of }),
      }
    }
    case 'podium':
      return { label: s.round, value: s.finished }
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

/**
 * Changes whenever the meaning of `next` or of pause changes. The primary button stays locked after a command
 * until this changes, so a double tap can never skip a phase (say, straight past the reveal).
 */
export function buttonLockKey(stage: Stage, autoStep: Timer | null): string {
  const clock = autoStep?.kind ?? 'manual'
  switch (stage.name) {
    case 'lobby':
      return 'lobby'
    case 'question':
      return `question:${stage.index}:${stage.timer.kind}`
    case 'reveal':
    case 'leaderboard':
    case 'break':
      return `${stage.name}:${stage.index}:${clock}`
    case 'podium':
      return `podium:${stage.revealed}:${clock}`
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

export type QuestionMark = 'done' | 'now' | 'next' | 'later'

/** Where question `i` sits relative to the current stage, for the run-order list. */
export function questionMark(i: number, stage: Stage): QuestionMark {
  switch (stage.name) {
    case 'lobby':
      return i === 0 ? 'next' : 'later'
    case 'question':
    case 'reveal':
      return i < stage.index ? 'done' : i === stage.index ? 'now' : i === stage.index + 1 ? 'next' : 'later'
    case 'leaderboard':
    case 'break':
      return i <= stage.index ? 'done' : i === stage.index + 1 ? 'next' : 'later'
    case 'podium':
      return 'done'
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

/** Highest score first; ties by name so rows do not jump around between snapshots. */
export function sortRoster(rows: readonly AdminPlayerRow[]): AdminPlayerRow[] {
  return [...rows].sort((a, b) => a.rank - b.rank)
}

export function filterRoster(rows: readonly AdminPlayerRow[], query: string): AdminPlayerRow[] {
  const q = query.trim().toLocaleLowerCase()
  return q === '' ? [...rows] : rows.filter((r) => r.name.toLocaleLowerCase().includes(q))
}

/** The search box only earns its space once the list no longer fits at a glance. */
export const SEARCH_THRESHOLD = 10

/**
 * The server reveals by itself at the deadline. A `next` arriving just after that would land in the
 * reveal and skip straight to the leaderboard, so the last moment of a question is off limits.
 */
export const END_GUARD_MS = 1500

export function tooLateToEnd(stage: Stage, offsetMs: number, localNow: number): boolean {
  return (
    stage.name === 'question' &&
    stage.timer.kind === 'running' &&
    remainingMs(stage.timer, offsetMs, localNow) < END_GUARD_MS
  )
}

/** The server's error codes in words the host understands. Unknown codes pass through. */
export function commandErrorText(code: string): string {
  switch (code) {
    case 'invalid-phase':
      return s.errInvalidPhase
    case 'unauthorized':
      return s.errUnauthorized
    case 'player-not-found':
      return s.errPlayerNotFound
    case 'in-practice':
      return s.errInPractice
    case 'stale':
      return s.errInvalidPhase
    default:
      return code
  }
}

/** The "Big screen: Welcome | Game lobby" switch. Mid-game it is shown but locked on the game. */
export type ScreenSwitch =
  | { kind: 'switchable'; current: ScreenMode; gameLabel: string; hint: string }
  | { kind: 'locked'; gameLabel: string; hint: string }

export function screenSwitch(stage: Stage, screen: ScreenMode): ScreenSwitch {
  if (!welcomeAllowed(stage)) return { kind: 'locked', gameLabel: s.screenGame, hint: s.screenHintPlaying }
  const lobby = stage.name === 'lobby'
  const hint =
    screen === 'welcome'
      ? lobby
        ? s.screenHintWelcome
        : s.screenHintWelcomeAfter
      : lobby
        ? s.screenHintLobby
        : s.screenHintPodium
  return { kind: 'switchable', current: screen, gameLabel: lobby ? s.screenLobby : s.screenPodium, hint }
}

/** Whether the stage shown changes once the command lands; if not, the buttons unlock on the ack. */
export function movesStage(command: AdminCommand): boolean {
  switch (command.type) {
    case 'kick':
    case 'show-welcome':
    case 'show-game':
    case 'set-auto':
      return false
    case 'start':
    case 'next':
    case 'pause':
    case 'resume':
    case 'redo':
    case 'end':
    case 'reset':
      return true
    default: {
      const _exhaustive: never = command
      return _exhaustive
    }
  }
}
