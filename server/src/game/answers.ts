import type { AnswerRequest, PlayerId } from '../../../shared/protocol'
import { scoreChoice, scoreMap } from '../../../shared/scoring'
import type { Question } from '../../../shared/quiz'
import { activePlayers, isActive, type Change, type Player, type Room } from './model'
import { stampWait } from './wait'

/** A confirm sent just before time-up still counts if it arrives within this window. The reveal waits for it, so no guest can see the answer while answers are still accepted. */
export const SUBMIT_GRACE_MS = 1000

/** Once everyone has locked in, the reveal waits this long so the last guest to tap sees "Locked in". */
export const ALL_IN_BEAT_MS = 1500

function roundResult(player: Player, question: Question) {
  const entry = player.entries[question.id]
  const elapsed = entry?.kind === 'locked' ? entry.elapsedMs : question.timeLimitSec * 1000
  return question.kind === 'map'
    ? scoreMap(question, entry?.answer.kind === 'map' ? entry.answer.guess : null, elapsed)
    : scoreChoice(question, entry?.answer.kind === 'choice' ? entry.answer.choice : null, elapsed)
}

export function reveal(room: Room): Room {
  if (room.phase.name !== 'question') return room
  const { index } = room.phase
  const question = room.quiz.questions[index]
  return {
    ...room,
    phase: { name: 'reveal', index },
    players: room.players.map((p) =>
      !isActive(p) ? p : { ...p, results: { ...p.results, [question.id]: roundResult(p, question) } },
    ),
  }
}

/** Every online guest has locked an answer, with at least one online and the timer running. Offline guests do
 * not hold up the room; their draft is still scored at the reveal. */
export function everyoneAnswered(room: Room): boolean {
  const phase = room.phase
  if (phase.name !== 'question' || phase.timer.kind !== 'running') return false
  const id = room.quiz.questions[phase.index].id
  const online = activePlayers(room).filter((p) => p.presence.kind === 'online')
  return online.length > 0 && online.every((p) => p.entries[id]?.kind === 'locked')
}

/**
 * Notes when everyone came to have answered, or forgets it once someone has not (a new or returning guest,
 * a pause, a redo). The beat runs from that moment, so a guest who refreshes their phone is back before it ends.
 */
export function trackAllIn(room: Room, now: number): Room {
  const phase = room.phase
  if (phase.name !== 'question') return room
  if (everyoneAnswered(room))
    return phase.allInSince === undefined ? { ...room, phase: { ...phase, allInSince: now } } : room
  if (phase.allInSince === undefined) return room
  const { allInSince: _forgotten, ...rest } = phase
  return { ...room, phase: rest }
}

/** A beat after everyone has answered, never later than the deadline; null while anyone is still answering. */
export function earlyRevealAt(room: Room): number | null {
  const phase = room.phase
  if (phase.name !== 'question' || phase.timer.kind !== 'running' || phase.allInSince === undefined) return null
  return Math.min(phase.allInSince + ALL_IN_BEAT_MS, phase.timer.deadline + SUBMIT_GRACE_MS)
}

/** When the server reveals the running question by itself; null when paused or not in a question. */
export function revealAt(room: Room): number | null {
  const phase = room.phase
  if (phase.name !== 'question' || phase.timer.kind !== 'running') return null
  return earlyRevealAt(room) ?? phase.timer.deadline + SUBMIT_GRACE_MS
}

export function timeout(room: Room, now: number): Room {
  const at = revealAt(room)
  return at !== null && now >= at ? stampWait(room, reveal(room), now) : room
}

export function answer(room: Room, playerId: PlayerId, request: AnswerRequest, submit: boolean, now: number): Change {
  const phase = room.phase
  if (phase.name !== 'question') return { ok: false, error: 'not-question' }
  const q = room.quiz.questions[phase.index]
  if (
    request.questionId !== q.id ||
    request.answer.kind !== q.kind ||
    (request.answer.kind === 'choice' && q.kind === 'choice' && request.answer.choice >= q.options.length)
  )
    return { ok: false, error: 'invalid-answer' }
  const player = room.players.find((p) => p.id === playerId && isActive(p))
  if (!player) return { ok: false, error: 'not-joined' }
  if (player.entries[q.id]?.kind === 'locked') return { ok: false, error: 'locked' }
  if (phase.timer.kind === 'paused') return { ok: false, error: 'paused' }
  if (now > phase.timer.deadline + (submit ? SUBMIT_GRACE_MS : 0)) return { ok: false, error: 'too-late' }
  const elapsedMs = Math.max(0, q.timeLimitSec * 1000 - (phase.timer.deadline - now))
  const updated: Player = {
    ...player,
    entries: {
      ...player.entries,
      [q.id]: submit
        ? { kind: 'locked', answer: request.answer, receivedAt: now, elapsedMs }
        : { kind: 'draft', answer: request.answer },
    },
  }
  return { ok: true, room: { ...room, players: room.players.map((p) => (p.id === playerId ? updated : p)) } }
}
