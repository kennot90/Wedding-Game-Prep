import { breakPhotoMs } from '../../../shared/event'
import {
  publicPodium,
  toPublicQuestion,
  type AdminSnapshot,
  type Me,
  type PlayerSnapshot,
  type PlayerStage,
  type ScreenSnapshot,
  type ScreenStage,
} from '../../../shared/protocol'
import {
  activePlayers,
  currentIndex,
  lastRevealedQuestion,
  roundCounts,
  standings,
  score,
  shownScreen,
  type Player,
  type Room,
} from './model'
import { autoWait, breakNumber } from './wait'

/** How many leaders a phone's leaderboard lists; the big screen still shows the top 10. */
export const PHONE_TOP_ROWS = 5

type Standings = ReturnType<typeof standings>

/** Share one board for this room update only. Each phone still gets its own answers and score. */
export function snapshotsFor(room: Room, publicUrl: string, now: number) {
  const board = standings(room)
  const screen = screenSnapshot(room, publicUrl, now, board)
  return {
    screen,
    admin: adminSnapshot(room, screen, board),
    player: (player: Player) => playerSnapshot(room, player, now, board),
  }
}

/** The guest's own standing. Gaps carry points only, never the neighbours' names. */
function me(room: Room, player: Player, board: Standings): Me {
  const lastRound = lastRevealedQuestion(room)
  const row = board.byId.get(player.id)
  const rank = board.hasScores ? (row?.rank ?? null) : null
  // Ranks start at one. Keep neighbouring scores private during the podium.
  const showGaps = rank !== null && room.phase.name !== 'podium'
  const above = showGaps ? board.rows[rank - 2] : undefined
  const below = showGaps ? board.rows[rank] : undefined
  return {
    id: player.id,
    name: player.name,
    lang: player.lang,
    score: row?.score ?? score(room, player),
    rank,
    prevRank: row?.prevRank ?? null,
    lastPoints: lastRound ? (player.results[lastRound.id]?.points ?? null) : null,
    gapAbove: row && above ? above.score - row.score : null,
    gapBelow: row && below ? row.score - below.score : null,
  }
}

export function playerSnapshot(room: Room, player: Player, now: number, board = standings(room)): PlayerSnapshot {
  const { rows } = board
  const phase = room.phase
  let stage: PlayerStage
  if (player.presence.kind === 'kicked') stage = { name: 'kicked' }
  else
    switch (phase.name) {
      case 'lobby':
        stage = { name: 'lobby', playerCount: rows.length }
        break
      case 'question': {
        const q = room.quiz.questions[phase.index]
        const entry = player.entries[q.id]
        stage = {
          name: 'question',
          index: phase.index,
          question: toPublicQuestion(q),
          timer: phase.timer,
          mine: entry ? { answer: entry.answer, locked: entry.kind === 'locked' } : null,
        }
        break
      }
      case 'reveal': {
        const question = room.quiz.questions[phase.index]
        stage = { name: 'reveal', index: phase.index, question, result: player.results[question.id] ?? null }
        break
      }
      case 'leaderboard':
        // A phone shows the guest's own standing first, then the top 5, so the card fits without scrolling.
        stage = { name: 'leaderboard', index: phase.index, top: rows.slice(0, PHONE_TOP_ROWS) }
        break
      case 'break':
        stage = { name: 'break', index: phase.index }
        break
      case 'podium':
        stage = publicPodium(rows, phase.revealed)
        break
      default: {
        const exhaustive: never = phase
        return exhaustive
      }
    }
  return {
    role: 'player',
    languages: room.quiz.languages,
    serverNow: now,
    room: room.code,
    rounds: roundCounts(room),
    me: me(room, player, board),
    stage,
  }
}

function screenSnapshot(room: Room, publicUrl: string, now: number, board: Standings): ScreenSnapshot {
  const players = activePlayers(room)
  const phase = room.phase
  let stage: ScreenStage
  switch (phase.name) {
    case 'lobby':
      stage = { name: 'lobby', names: players.map((p) => p.name) }
      break
    case 'question': {
      const q = room.quiz.questions[phase.index]
      stage = {
        name: 'question',
        index: phase.index,
        question: toPublicQuestion(q),
        timer: phase.timer,
        answered: players.filter((p) => p.entries[q.id]?.kind === 'locked').length,
      }
      break
    }
    case 'reveal': {
      const question = room.quiz.questions[phase.index]
      const results = players.map((p) => ({ player: p, result: p.results[question.id] }))
      const pins = results
        .flatMap(({ player, result }) =>
          result?.kind === 'map' && result.guess !== null && result.distanceKm !== null
            ? [
                {
                  playerId: player.id,
                  name: player.name,
                  guess: result.guess,
                  points: result.points,
                  distance: result.distanceKm,
                },
              ]
            : [],
        )
        .sort((a, b) => a.distance - b.distance)
        .map(({ distance: _distance, ...pin }) => pin)
      const choiceCounts =
        question.kind === 'choice'
          ? question.options.map(
              (_, i) => results.filter(({ result }) => result?.kind === 'choice' && result.choice === i).length,
            )
          : []
      stage = {
        name: 'reveal',
        index: phase.index,
        question,
        pins,
        choiceCounts,
        answered: players.filter((p) => p.entries[question.id]).length,
      }
      break
    }
    case 'leaderboard':
      stage = { name: 'leaderboard', index: phase.index, rows: board.rows }
      break
    case 'break':
      stage = {
        name: 'break',
        index: phase.index,
        nth: breakNumber(room, phase.index),
        since: phase.since,
        slideMs: breakPhotoMs(room.auto.breakSec),
      }
      break
    case 'podium':
      stage = publicPodium(board.rows, phase.revealed)
      break
    default: {
      const exhaustive: never = phase
      return exhaustive
    }
  }
  return {
    role: 'screen',
    languages: room.quiz.languages,
    serverNow: now,
    room: room.code,
    joinUrl: `${publicUrl}/play?room=${room.code}`,
    screen: shownScreen(room),
    rounds: roundCounts(room),
    players: players.length,
    connected: players.filter((p) => p.presence.kind === 'online').length,
    stage,
    autoStep: autoWait(room),
  }
}

function adminSnapshot(room: Room, screen: ScreenSnapshot, board: Standings): AdminSnapshot {
  const id = room.quiz.questions[currentIndex(room)]?.id
  // While the question runs only a confirmed answer counts; from the reveal on, an unconfirmed pin or
  // choice was scored too, so the tick matches the "Answered" count above the list.
  const counted = (p: Player) =>
    !!id && (room.phase.name === 'question' ? p.entries[id]?.kind === 'locked' : p.entries[id] !== undefined)
  return {
    ...screen,
    role: 'admin',
    roster: board.players.map((p, i) => ({
      rank: board.rows[i].rank,
      id: p.id,
      name: p.name,
      lang: p.lang,
      connected: p.presence.kind === 'online',
      score: board.rows[i].score,
      answeredCurrent: counted(p),
    })),
    upcoming: room.quiz.questions
      .map((q, index) => ({ index, prompt: q.prompt, kind: q.kind }))
      .filter((q) => q.index > currentIndex(room)),
    auto: room.auto,
  }
}
