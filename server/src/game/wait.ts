import {
  breakFollows,
  podiumDone,
  roundNumber,
  stageKey,
  type AutoSettings,
  type Timer,
} from '../../../shared/protocol'
import type { Quiz } from '../../../shared/quiz'
import { roundCounts, type Phase, type Room } from './model'

// How long each stage between questions waits before the game moves on by itself.

type Waiting = Exclude<Phase, { name: 'lobby' | 'question' }>

export function isWaiting(phase: Phase): phase is Waiting {
  return phase.name !== 'lobby' && phase.name !== 'question'
}

/** The wait for a stage under these settings; null for a stage that never moves on by itself. */
export function waitSec(phase: Phase, auto: AutoSettings, quiz: Quiz): number | null {
  switch (phase.name) {
    case 'lobby':
    case 'question':
      return null
    case 'reveal': {
      const question = quiz.questions[phase.index]
      if (question?.practice) return auto.practiceSec
      return question?.kind === 'map' ? auto.mapRevealSec : auto.revealSec
    }
    case 'leaderboard':
      return quiz.questions[phase.index]?.practice ? auto.practiceSec : auto.leaderboardSec
    case 'break':
      return auto.breakSec
    case 'podium':
      return podiumDone(phase.revealed) ? null : auto.podiumStepSec
    default: {
      const exhaustive: never = phase
      return exhaustive
    }
  }
}

function restart(room: Room, now: number): Room {
  const phase = room.phase
  if (!isWaiting(phase)) return room
  const sec = waitSec(phase, room.auto, room.quiz)
  const { wait: _old, ...rest } = phase
  return {
    ...room,
    phase: sec === null ? rest : { ...rest, wait: { kind: 'running', deadline: now + sec * 1000 } },
  }
}

/**
 * Every new stage starts its wait afresh, so a manual Next resets the clock just like an automatic step.
 * A settings change restarts a running wait with the new timings; a paused one stays paused.
 */
export function stampWait(before: Room, after: Room, now: number, settingsChanged = false): Room {
  if (stageKey(before.phase) !== stageKey(after.phase)) return restart(after, now)
  if (settingsChanged && isWaiting(after.phase) && after.phase.wait?.kind !== 'paused') return restart(after, now)
  return after
}

/** The wait the host sees counting down; null when the game will not move on by itself. */
export function autoWait(room: Room): Timer | null {
  const phase = room.phase
  if (!room.auto.on || !isWaiting(phase) || waitSec(phase, room.auto, room.quiz) === null) return null
  return phase.wait ?? null
}

export function breakAfter(room: Room, index: number): boolean {
  return breakFollows(index, roundCounts(room), room.auto.breakAfter)
}

/** Which break this is, counting from 0, so each break can show different photos. */
export function breakNumber(room: Room, index: number): number {
  const round = roundNumber(index, roundCounts(room))
  return room.auto.breakAfter.filter((b) => b < round.n).length
}
