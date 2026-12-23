import {
  DEFAULT_AUTO,
  podiumDone,
  stageKey,
  welcomeAllowed,
  type AdminCommand,
  type AutoSettings,
  type JoinRequest,
  type PlayerId,
  type PlayerToken,
  type RoomCode,
} from '../../../shared/protocol'
import { practiceRounds, type Quiz } from '../../../shared/quiz'
import { reveal } from './answers'
import { type Change, type Room, currentIndex, isActive } from './model'
import { breakAfter, isWaiting, stampWait } from './wait'

export function createRoom(code: RoomCode, quiz: Quiz, auto: AutoSettings = DEFAULT_AUTO): Room {
  return { code, quiz, phase: { name: 'lobby' }, players: [], screen: 'welcome', auto }
}

export function join(
  room: Room,
  request: JoinRequest,
  identity: { id: PlayerId; token: PlayerToken; socketId: string },
  now: number,
): Change {
  if (request.token) {
    const existing = room.players.find((p) => p.token === request.token)
    if (existing?.presence.kind === 'kicked') return { ok: false, error: 'kicked' }
    // The host reset the game, or the guest left it: the phone asks for the name again rather than
    // silently becoming a new player under the old name.
    if (!existing || existing.presence.kind === 'left') return { ok: false, error: 'new-game' }
    return {
      ok: true,
      room: {
        ...room,
        players: room.players.map((p) =>
          p.id === existing.id
            ? { ...p, lang: request.lang, presence: { kind: 'online', socketId: identity.socketId } }
            : p,
        ),
      },
    }
  }
  // A guest who left frees their name, like one removed in the lobby.
  const taken = new Set(room.players.filter((p) => p.presence.kind !== 'left').map((p) => p.name))
  let name = request.name
  let suffix = 2
  while (taken.has(name)) name = `${request.name} (${suffix++})`
  return {
    ok: true,
    room: {
      ...room,
      players: [
        ...room.players,
        {
          id: identity.id,
          token: identity.token,
          name,
          lang: request.lang,
          joinedAt: now,
          order: Math.max(-1, ...room.players.map((p) => p.order)) + 1,
          presence: { kind: 'online', socketId: identity.socketId },
          entries: {},
          results: {},
          ...(request.joinKey ? { joinKey: request.joinKey } : {}),
        },
      ],
    },
  }
}

function startQuestion(room: Room, index: number, now: number): Room {
  const q = room.quiz.questions[index]
  return {
    ...room,
    phase: { name: 'question', index, timer: { kind: 'running', deadline: now + q.timeLimitSec * 1000 } },
  }
}

/**
 * Leaving the lobby or the finished podium (start, end, a reveal) always puts the game back on the big screen.
 * Each new stage starts its auto-run wait from now.
 */
export function command(room: Room, cmd: AdminCommand, now: number): Change {
  const result = transition(room, cmd, now)
  if (!result.ok) return result
  const next = stampWait(room, result.room, now, cmd.type === 'set-auto')
  return { ok: true, room: welcomeAllowed(next.phase) ? next : { ...next, screen: 'game' } }
}

function setAuto(room: Room, changes: Partial<AutoSettings>): Room {
  const auto = room.auto
  const breaks = changes.breakAfter ?? auto.breakAfter
  return {
    ...room,
    auto: {
      on: changes.on ?? auto.on,
      revealSec: changes.revealSec ?? auto.revealSec,
      mapRevealSec: changes.mapRevealSec ?? auto.mapRevealSec,
      practiceSec: changes.practiceSec ?? auto.practiceSec,
      leaderboardSec: changes.leaderboardSec ?? auto.leaderboardSec,
      podiumStepSec: changes.podiumStepSec ?? auto.podiumStepSec,
      breakSec: changes.breakSec ?? auto.breakSec,
      breakAfter: [...new Set(breaks)].sort((a, b) => a - b),
    },
  }
}

function transition(room: Room, cmd: AdminCommand, now: number): Change {
  const phase = room.phase
  const invalid: Change = { ok: false, error: 'invalid-phase' }
  switch (cmd.type) {
    case 'start':
      return phase.name === 'lobby' ? { ok: true, room: startQuestion(room, 0, now) } : invalid
    case 'next': {
      if (cmd.from !== stageKey(phase)) return { ok: false, error: 'stale' }
      switch (phase.name) {
        case 'lobby':
          return invalid
        case 'question':
          return { ok: true, room: reveal(room) }
        case 'reveal':
          // After the last question the podium follows the answer directly, so the prize winners stay a surprise.
          return {
            ok: true,
            room: {
              ...room,
              phase:
                phase.index + 1 < room.quiz.questions.length
                  ? { name: 'leaderboard', index: phase.index }
                  : { name: 'podium', index: phase.index, revealed: 0 },
            },
          }
        case 'leaderboard':
          if (breakAfter(room, phase.index))
            return { ok: true, room: { ...room, phase: { name: 'break', index: phase.index, since: now } } }
          return {
            ok: true,
            room:
              phase.index + 1 < room.quiz.questions.length
                ? startQuestion(room, phase.index + 1, now)
                : { ...room, phase: { name: 'podium', index: phase.index, revealed: 0 } },
          }
        case 'break':
          return { ok: true, room: startQuestion(room, phase.index + 1, now) }
        case 'podium':
          return podiumDone(phase.revealed)
            ? invalid
            : { ok: true, room: { ...room, phase: { ...phase, revealed: phase.revealed + 1 } } }
        default: {
          const exhaustive: never = phase
          return exhaustive
        }
      }
    }
    case 'pause':
      if (phase.name === 'question')
        return phase.timer.kind === 'running' && now < phase.timer.deadline
          ? {
              ok: true,
              room: {
                ...room,
                phase: { ...phase, timer: { kind: 'paused', remainingMs: phase.timer.deadline - now } },
              },
            }
          : invalid
      // Between questions, pause holds the auto-run clock so the emcee can talk for as long as needed.
      return room.auto.on && isWaiting(phase) && phase.wait?.kind === 'running'
        ? {
            ok: true,
            room: {
              ...room,
              phase: { ...phase, wait: { kind: 'paused', remainingMs: Math.max(0, phase.wait.deadline - now) } },
            },
          }
        : invalid
    case 'resume':
      if (phase.name === 'question')
        return phase.timer.kind === 'paused'
          ? {
              ok: true,
              room: {
                ...room,
                phase: { ...phase, timer: { kind: 'running', deadline: now + phase.timer.remainingMs } },
              },
            }
          : invalid
      return isWaiting(phase) && phase.wait?.kind === 'paused'
        ? {
            ok: true,
            room: { ...room, phase: { ...phase, wait: { kind: 'running', deadline: now + phase.wait.remainingMs } } },
          }
        : invalid
    case 'redo': {
      if (phase.name !== 'question' && phase.name !== 'reveal' && phase.name !== 'leaderboard') return invalid
      const id = room.quiz.questions[phase.index].id
      const players = room.players.map((p) => {
        const entries = { ...p.entries }
        delete entries[id]
        const results = { ...p.results }
        delete results[id]
        return { ...p, entries, results }
      })
      return { ok: true, room: startQuestion({ ...room, players }, phase.index, now) }
    }
    case 'kick':
      if (!room.players.some((p) => p.id === cmd.playerId && isActive(p)))
        return { ok: false, error: 'player-not-found' }
      return {
        ok: true,
        room: {
          ...room,
          players: room.players.map((p) => (p.id === cmd.playerId ? { ...p, presence: { kind: 'kicked' } } : p)),
        },
      }
    case 'end':
      // A podium after warm-ups alone would crown whoever joined first with 0 points; Reset is the way out.
      if (currentIndex(room) >= 0 && currentIndex(room) < practiceRounds(room.quiz.questions))
        return { ok: false, error: 'in-practice' }
      // Ending mid-question scores that question first, like "End question now", so its answers still count.
      return { ok: true, room: { ...reveal(room), phase: { name: 'podium', index: currentIndex(room), revealed: 0 } } }
    case 'reset':
      return { ok: true, room: createRoom(room.code, room.quiz, room.auto) }
    case 'show-welcome':
      return welcomeAllowed(phase) ? { ok: true, room: { ...room, screen: 'welcome' } } : invalid
    case 'show-game':
      return { ok: true, room: { ...room, screen: 'game' } }
    case 'set-auto':
      return { ok: true, room: setAuto(room, cmd.auto) }
    default: {
      const exhaustive: never = cmd
      return exhaustive
    }
  }
}

/** The host edits questions on the admin page. Only in the lobby, so no guest is mid-round or holds points. */
export function replaceQuiz(room: Room, quiz: Quiz): Change {
  return room.phase.name === 'lobby' ? { ok: true, room: { ...room, quiz } } : { ok: false, error: 'not-in-lobby' }
}

export function disconnect(room: Room, socketId: string): Room {
  return {
    ...room,
    players: room.players.map((p) =>
      p.presence.kind === 'online' && p.presence.socketId === socketId ? { ...p, presence: { kind: 'offline' } } : p,
    ),
  }
}

/** "Leave game": a lobby guest is removed so their name is free; mid-game they drop off the board. */
export function leave(room: Room, socketId: string): Change {
  const player = room.players.find((p) => p.presence.kind === 'online' && p.presence.socketId === socketId)
  if (!player) return { ok: false, error: 'not-joined' }
  return {
    ok: true,
    room: {
      ...room,
      players:
        room.phase.name === 'lobby'
          ? room.players.filter((p) => p.id !== player.id)
          : room.players.map((p) => (p.id === player.id ? { ...p, presence: { kind: 'left' } } : p)),
    },
  }
}
