import { z } from 'zod'
import {
  JoinKeySchema,
  AnswerSchema,
  AutoSettingsSchema,
  DEFAULT_AUTO,
  PlayerIdSchema,
  PlayerTokenSchema,
  PRIZE_PLACES,
  RoomCodeSchema,
  ScreenModeSchema,
  welcomeAllowed,
  type LeaderRow,
  type RoundCounts,
  type ScreenMode,
} from '../../../shared/protocol'
import { LangSchema, LatLngSchema, StoredQuizSchema, practiceRounds, type Question } from '../../../shared/quiz'

const TimerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('running'), deadline: z.number() }),
  z.object({ kind: z.literal('paused'), remainingMs: z.number().nonnegative() }),
])
const index = z.number().int().nonnegative()
/**
 * The wait before the server moves on by itself (see `auto.ts`), stamped whenever a stage begins. Absent only
 * in saves from before auto-run; the loader stamps one.
 */
const wait = TimerSchema.optional()
/** Saves from before map rounds (or practice rounds) had their own times take the defaults; every saved value stays as it was. */
const SavedAutoSchema = AutoSettingsSchema.extend({
  mapRevealSec: AutoSettingsSchema.shape.mapRevealSec.default(DEFAULT_AUTO.mapRevealSec),
  practiceSec: AutoSettingsSchema.shape.practiceSec.default(DEFAULT_AUTO.practiceSec),
})
const PhaseSchema = z.discriminatedUnion('name', [
  z.object({ name: z.literal('lobby') }),
  z.object({
    name: z.literal('question'),
    index,
    timer: TimerSchema,
    /** When every online guest had locked an answer; the reveal follows a beat later. See `trackAllIn`. */
    allInSince: z.number().optional(),
  }),
  z.object({ name: z.literal('reveal'), index, wait }),
  z.object({ name: z.literal('leaderboard'), index, wait }),
  /** The slideshow photos after round `index`, from `since`. */
  z.object({ name: z.literal('break'), index, since: z.number(), wait }),
  z.object({
    name: z.literal('podium'),
    index: z.number().int().min(-1),
    /** Saves from the three-place podium (0..3) still load: the count only ever grew. */
    revealed: z.number().int().min(0).max(PRIZE_PLACES),
    wait,
  }),
])
const PresenceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('online'), socketId: z.string() }),
  z.object({ kind: z.literal('offline') }),
  z.object({ kind: z.literal('kicked') }),
  /** Chose "Leave game" mid-game. Off the board like a kicked guest; their token no longer rejoins. */
  z.object({ kind: z.literal('left') }),
])
const EntrySchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('draft'), answer: AnswerSchema }),
  z.object({
    kind: z.literal('locked'),
    answer: AnswerSchema,
    receivedAt: z.number(),
    elapsedMs: z.number().nonnegative(),
  }),
])
const resultBase = { points: z.number().nonnegative(), answerMs: z.number().nonnegative() }
const ResultSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('map'),
    guess: LatLngSchema.nullable(),
    distanceKm: z.number().nonnegative().nullable(),
    ...resultBase,
  }),
  z.object({ kind: z.literal('choice'), choice: z.number().int().nullable(), correct: z.boolean(), ...resultBase }),
])
export const PlayerSchema = z.object({
  id: PlayerIdSchema,
  token: PlayerTokenSchema,
  name: z.string(),
  lang: LangSchema,
  joinedAt: z.number(),
  order: z.number().int().nonnegative(),
  presence: PresenceSchema,
  entries: z.record(EntrySchema),
  results: z.record(ResultSchema),
  /** The key the phone's first join carried: a retry after a lost ack (even across a restart) finds this guest. */
  joinKey: JoinKeySchema.optional(),
})
export const RoomSchema = z
  .object({
    code: RoomCodeSchema,
    quiz: StoredQuizSchema,
    phase: PhaseSchema,
    players: z.array(PlayerSchema),
    /** The host's choice for the big screen. Saves from before the welcome card have none. */
    screen: ScreenModeSchema.default('welcome'),
    /** Saves from before auto-run take the defaults. */
    auto: SavedAutoSchema.default(() => ({ ...DEFAULT_AUTO, breakAfter: [...DEFAULT_AUTO.breakAfter] })),
  })
  .superRefine((room, ctx) => {
    if ('index' in room.phase && room.phase.index >= room.quiz.questions.length)
      ctx.addIssue({ code: 'custom', message: 'Question index outside quiz' })
    if (
      new Set(room.players.map((p) => p.id)).size !== room.players.length ||
      new Set(room.players.map((p) => p.token)).size !== room.players.length
    )
      ctx.addIssue({ code: 'custom', message: 'Duplicate player identity' })
  })
export type Room = z.infer<typeof RoomSchema>
export type Player = z.infer<typeof PlayerSchema>
export type Phase = Room['phase']
export type Change = { ok: true; room: Room } | { ok: false; error: string }

/** Kicked and departed guests stay in `players` (their answers were scored) but vanish from boards and counts. */
export function isActive(player: Player) {
  return player.presence.kind !== 'kicked' && player.presence.kind !== 'left'
}

export function activePlayers(room: Room) {
  return room.players.filter(isActive)
}

/** What the big screen shows: the host's choice, unless a game is running (see `welcomeAllowed`). */
export function shownScreen(room: Room): ScreenMode {
  return room.screen === 'welcome' && welcomeAllowed(room.phase) ? 'welcome' : 'game'
}

export function roundCounts(room: Room): RoundCounts {
  const practice = practiceRounds(room.quiz.questions)
  return { practice, scored: room.quiz.questions.length - practice }
}

export function currentIndex(room: Room) {
  return 'index' in room.phase ? room.phase.index : -1
}

/** The last question whose results are in: the current one from its reveal on, else the one before. */
function lastRevealedIndex(room: Room) {
  const phase = room.phase
  switch (phase.name) {
    case 'lobby':
      return -1
    case 'question':
      return phase.index - 1
    case 'reveal':
    case 'leaderboard':
    case 'break':
    case 'podium':
      return phase.index
    default: {
      const exhaustive: never = phase
      return exhaustive
    }
  }
}

export function lastRevealedQuestion(room: Room): Question | null {
  return room.quiz.questions[lastRevealedIndex(room)] ?? null
}

/** The latest scored question with results in, skipping practice rounds; null in the lobby and during practice. */
export function lastScoredQuestion(room: Room): Question | null {
  for (let i = lastRevealedIndex(room); i >= 0; i--) {
    const q = room.quiz.questions[i]
    if (q && !q.practice && room.players.some((p) => p.results[q.id])) return q
  }
  return null
}

/** Questions whose points count: every scored round, minus `without` (to rank as things stood before it). */
function counted(room: Room, without: Question | null) {
  return room.quiz.questions.filter((q) => !q.practice && q.id !== without?.id)
}

export function score(room: Room, player: Player, without: Question | null = null) {
  return counted(room, without).reduce((sum, q) => sum + (player.results[q.id]?.points ?? 0), 0)
}

/** Best first. A tie on points goes to whoever took less time answering in total, then to who joined first. */
function rankedPlayers(room: Room, without: Question | null = null) {
  const completed = counted(room, without).filter((q) => room.players.some((p) => p.results[q.id]))
  const answerTime = (p: Player) =>
    completed.reduce((sum, q) => sum + (p.results[q.id]?.answerMs ?? q.timeLimitSec * 1000), 0)
  const points = new Map(room.players.map((p) => [p.id, score(room, p, without)]))
  const pointsOf = (p: Player) => points.get(p.id) ?? 0
  const players = activePlayers(room).sort(
    (a, b) =>
      pointsOf(b) - pointsOf(a) || answerTime(a) - answerTime(b) || a.joinedAt - b.joinedAt || a.order - b.order,
  )
  return { players, pointsOf }
}

/**
 * The board, with movement over the latest scored round (see `lastScoredQuestion`). `prevRank` ranks the same
 * players without that round, so a kick or a late joiner never shows as movement; it is null for the first
 * scored round, since there was no board before it.
 */
export function standings(room: Room) {
  const latest = lastScoredQuestion(room)
  const hadBoard = latest !== null && counted(room, latest).some((q) => room.players.some((p) => p.results[q.id]))
  const before = hadBoard ? new Map(rankedPlayers(room, latest).players.map((p, i) => [p.id, i + 1])) : null
  const { players, pointsOf } = rankedPlayers(room)
  const rows: LeaderRow[] = players.map((p, i) => ({
    rank: i + 1,
    playerId: p.id,
    name: p.name,
    score: pointsOf(p),
    prevRank: before?.get(p.id) ?? null,
    gained: latest ? (p.results[latest.id]?.points ?? 0) : 0,
  }))
  // Until the first scored reveal the host still needs a roster, but join order is not a guest rank.
  const byId = new Map(rows.map((row) => [row.playerId, row]))
  return { players, rows, byId, hasScores: latest !== null }
}
