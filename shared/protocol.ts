import { z } from 'zod'
import type { EventInfo } from './event'
import {
  LangSchema,
  MAX_OPTIONS,
  LatLngSchema,
  type ChoiceQuestion,
  type Lang,
  type LatLng,
  type MapQuestion,
  type Question,
} from './quiz'
import type { RoundResult } from './scoring'

// The live game contract between the server and every screen.
//
// Rules this file encodes:
// - The server owns the clock, the answers and the scores. Clients send intent only, never timestamps.
// - Phones never receive `answer`, `answerLabel` or `correctIndex` before the reveal (PublicQuestion).
// - Every change sends a full snapshot to each client. Snapshots are idempotent, so a refreshed or
//   reconnected client just renders the latest one. There are no incremental events to miss.

// ---------- Identifiers ----------

export const RoomCodeSchema = z
  .string()
  .regex(/^\d{4}$/)
  .brand<'RoomCode'>()
export type RoomCode = z.infer<typeof RoomCodeSchema>

export const PlayerIdSchema = z.string().min(1).brand<'PlayerId'>()
export type PlayerId = z.infer<typeof PlayerIdSchema>

/** Secret kept in the phone's localStorage. Presenting it again rejoins as the same player. */
export const PlayerTokenSchema = z.string().min(16).brand<'PlayerToken'>()
export type PlayerToken = z.infer<typeof PlayerTokenSchema>

export const AdminTokenSchema = z.string().min(16).brand<'AdminToken'>()
export type AdminToken = z.infer<typeof AdminTokenSchema>

export const QuestionIdSchema = z.string().min(1)

// ---------- Client → server (parsed by the server at the socket boundary) ----------

export const AnswerSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('map'), guess: LatLngSchema }).strict(),
  z.object({ kind: z.literal('choice'), choice: z.number().int().min(0).lt(MAX_OPTIONS) }).strict(),
])
export type Answer = z.infer<typeof AnswerSchema>

export const JoinKeySchema = z
  .string()
  .regex(/^[0-9a-f]{32}$/)
  .brand<'JoinKey'>()
export type JoinKey = z.infer<typeof JoinKeySchema>

export const NICKNAME_MAX = 16

/** A name of only zero-width or other invisible characters would show as a blank on the big screen. */
export const hasVisibleCharacter = (name: string) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(name)

export const JoinRequestSchema = z
  .object({
    room: RoomCodeSchema,
    name: z.string().trim().min(1).max(NICKNAME_MAX).refine(hasVisibleCharacter),
    lang: LangSchema,
    token: PlayerTokenSchema.optional(),
    /** Random per tab and sent with a first join, so a retry after a lost ack gets the same guest back, not "Amy (2)". */
    joinKey: JoinKeySchema.optional(),
  })
  .strict()
export type JoinRequest = z.infer<typeof JoinRequestSchema>

export type JoinResponse =
  | { ok: true; token: PlayerToken; playerId: PlayerId }
  /** `new-game`: the token is from a game the host has since reset, so the phone asks for the name again. */
  | { ok: false; error: 'room-not-found' | 'invalid' | 'kicked' | 'new-game' }

/** Same shape for a draft (pin moved, not confirmed) and a submit (confirmed, locked). */
export const AnswerRequestSchema = z.object({ questionId: QuestionIdSchema, answer: AnswerSchema }).strict()
export type AnswerRequest = z.infer<typeof AnswerRequestSchema>

export const SetLangRequestSchema = z.object({ lang: LangSchema }).strict()

export const WatchRequestSchema = z.object({ room: RoomCodeSchema }).strict()

// Short login attempts must still reach the normal authentication and lockout checks.
export const MIN_HOST_PASSWORD_LENGTH = 12
export const MAX_HOST_PASSWORD_LENGTH = 200
export const AdminAuthRequestSchema = z.object({ password: z.string().min(1).max(MAX_HOST_PASSWORD_LENGTH) }).strict()
export type AdminAuthResponse = { ok: true; token: AdminToken } | { ok: false; error: 'wrong-password' | 'locked' }

// ---------- Auto-run ----------

/** Bounds for each wait, in seconds. Short minimums let a rehearsal or test run the whole game in a minute. */
export const AUTO_LIMITS = {
  revealSec: { min: 1, max: 300 },
  mapRevealSec: { min: 1, max: 300 },
  practiceSec: { min: 1, max: 300 },
  leaderboardSec: { min: 1, max: 300 },
  podiumStepSec: { min: 1, max: 60 },
  breakSec: { min: 1, max: 600 },
} as const
const seconds = (limits: { min: number; max: number }) => z.number().int().min(limits.min).max(limits.max)

/**
 * How the game moves on with nobody pressing Next. Questions always end on their own; with `on`, so do the
 * reveal, the leaderboard, a photo break and each podium place. A map round's reveal (`mapRevealSec`) gets
 * longer than a multiple-choice one (`revealSec`): it zooms in to the answer and is the story the emcee tells.
 * Practice rounds are only a warm-up, so their answer and the card after it each wait just `practiceSec`. `breakAfter` holds scored round numbers
 * (practice rounds do not count), and its photo breaks happen whether or not `on` is set.
 */
export const AutoSettingsSchema = z
  .object({
    on: z.boolean(),
    revealSec: seconds(AUTO_LIMITS.revealSec),
    mapRevealSec: seconds(AUTO_LIMITS.mapRevealSec),
    practiceSec: seconds(AUTO_LIMITS.practiceSec),
    leaderboardSec: seconds(AUTO_LIMITS.leaderboardSec),
    podiumStepSec: seconds(AUTO_LIMITS.podiumStepSec),
    breakSec: seconds(AUTO_LIMITS.breakSec),
    breakAfter: z.array(z.number().int().min(1).max(100)).max(20),
  })
  .strict()
export type AutoSettings = z.infer<typeof AutoSettingsSchema>

export const DEFAULT_AUTO: AutoSettings = {
  on: true,
  revealSec: 10,
  mapRevealSec: 30,
  practiceSec: 6,
  leaderboardSec: 10,
  podiumStepSec: 3,
  breakSec: 30,
  breakAfter: [3, 7],
}

export const AdminCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }).strict(),
  /**
   * question → reveal (ends the timer early), reveal → leaderboard, leaderboard → next question, a photo
   * break or the podium, break → next question, podium → reveal next place. `from` is the stageKey the host was looking at, so a late or doubled tap
   * (or two admin devices) cannot skip a stage.
   */
  z.object({ type: z.literal('next'), from: z.string().min(1).max(40) }).strict(),
  z.object({ type: z.literal('pause') }).strict(),
  z.object({ type: z.literal('resume') }).strict(),
  /** Discards the current question's answers and points and restarts its timer. */
  z.object({ type: z.literal('redo') }).strict(),
  z.object({ type: z.literal('kick'), playerId: PlayerIdSchema }).strict(),
  /** Jumps to the podium. */
  z.object({ type: z.literal('end') }).strict(),
  /** Back to the lobby with all players and scores cleared. */
  z.object({ type: z.literal('reset') }).strict(),
  /** Big screen shows the welcome scenes (event card and slideshow). Only where `welcomeAllowed`. */
  z.object({ type: z.literal('show-welcome') }).strict(),
  /** Big screen shows the game (the lobby's join QR, or the podium). */
  z.object({ type: z.literal('show-game') }).strict(),
  /** Changes some auto-run settings. Any change restarts the current wait with the new timings. */
  z.object({ type: z.literal('set-auto'), auto: AutoSettingsSchema.partial().strict() }).strict(),
])
export type AdminCommand = z.infer<typeof AdminCommandSchema>

// ---------- Podium ----------

/** The places that win a prize, best first. The podium reveals them one at a time from the last one up. */
export const PRIZE_RANKS = [1, 2, 3, 4, 5] as const
export type PrizeRank = (typeof PRIZE_RANKS)[number]
export const PRIZE_PLACES = PRIZE_RANKS.length

/** `revealed` counts podium places shown so far, from the last prize up: 1 → 5th, 5 → every place down to 1st. */
export function isPlaceRevealed(rank: number, revealed: number): boolean {
  return rank >= 1 && rank <= PRIZE_PLACES && rank > PRIZE_PLACES - revealed
}

// The projector and phones receive only announced places, even on a fresh connection.
type PodiumStage = { name: 'podium'; revealed: number; top: LeaderRow[] }

export function publicPodium(rows: LeaderRow[], revealed: number): PodiumStage {
  return {
    name: 'podium',
    revealed,
    top: rows.slice(0, PRIZE_PLACES).filter((row) => isPlaceRevealed(row.rank, revealed)),
  }
}

export function podiumDone(revealed: number): boolean {
  return revealed >= PRIZE_PLACES
}

/** Short label for "where the game is", shared by the host page and the server to detect stale taps. */
export function stageKey(stage: { name: string; index?: number; revealed?: number }): string {
  return stage.name === 'podium' ? `podium:${stage.revealed}` : `${stage.name}:${stage.index ?? ''}`
}

export const ScreenModeSchema = z.enum(['welcome', 'game'])
export type ScreenMode = z.infer<typeof ScreenModeSchema>

/**
 * The welcome card may cover the big screen only while no game is running: in the lobby, or at the
 * podium once every prize place is out. Any change into another phase switches the screen to the game.
 */
export function welcomeAllowed(stage: { name: string; revealed?: number }): boolean {
  return (
    stage.name === 'lobby' || (stage.name === 'podium' && stage.revealed !== undefined && podiumDone(stage.revealed))
  )
}

export const AdminCommandRequestSchema = z.object({ token: AdminTokenSchema, command: AdminCommandSchema }).strict()
export const AdminWatchRequestSchema = z.object({ token: AdminTokenSchema }).strict()

export type Ack = { ok: true } | { ok: false; error: string }

// ---------- Server → client ----------

export type PublicMapQuestion = Omit<MapQuestion, 'answer' | 'answerLabel'>
export type PublicChoiceQuestion = Omit<ChoiceQuestion, 'correctIndex'>
export type PublicQuestion = PublicMapQuestion | PublicChoiceQuestion

/** Built field by field (no spread) so a new secret field on Question can never leak by accident. */
export function toPublicQuestion(q: Question): PublicQuestion {
  const base = {
    id: q.id,
    prompt: q.prompt,
    media: q.media,
    timeLimitSec: q.timeLimitSec,
    maxPoints: q.maxPoints,
    practice: q.practice,
  }
  switch (q.kind) {
    case 'map':
      return {
        ...base,
        kind: 'map',
        view: q.view,
        fullRadiusKm: q.fullRadiusKm,
        falloffKm: q.falloffKm,
        guides: q.guides,
      }
    case 'choice':
      return { ...base, kind: 'choice', options: q.options }
    default: {
      const _exhaustive: never = q
      return _exhaustive
    }
  }
}

/** Practice rounds open the quiz and are numbered on their own: "Practice 1 of 2", then "Round 1 of 10". */
export interface RoundCounts {
  practice: number
  scored: number
}

export type RoundNumber = { practice: boolean; n: number; of: number }

export function roundNumber(index: number, rounds: RoundCounts): RoundNumber {
  return index < rounds.practice
    ? { practice: true, n: index + 1, of: rounds.practice }
    : { practice: false, n: index - rounds.practice + 1, of: rounds.scored }
}

/** A photo break follows round `index`'s leaderboard: a scored round listed in `breakAfter`, never the last. */
export function breakFollows(index: number, rounds: RoundCounts, breakAfter: readonly number[]): boolean {
  const round = roundNumber(index, rounds)
  return !round.practice && round.n < round.of && breakAfter.includes(round.n)
}

/** Server epoch ms. Clients convert with the offset from `serverNow` on each snapshot. */
export type Timer = { kind: 'running'; deadline: number } | { kind: 'paused'; remainingMs: number }

export interface LeaderRow {
  rank: number
  playerId: PlayerId
  name: string
  score: number
  /** Place before the latest scored round; null for the first scored round. */
  prevRank: number | null
  /** Points from the latest scored round. */
  gained: number
}

export interface Me {
  id: PlayerId
  name: string
  lang: Lang
  score: number
  /** null until the first scored reveal. */
  rank: number | null
  /** Place before the latest scored round; null until there have been two. */
  prevRank: number | null
  /** Points from the latest revealed round, practice included so guests see how scoring works; null before any reveal. */
  lastPoints: number | null
  /** Points behind the player one place up and ahead of the one below. No names, so the podium stays a surprise. */
  gapAbove: number | null
  gapBelow: number | null
}

export type PlayerStage =
  | { name: 'lobby'; playerCount: number }
  | {
      name: 'question'
      index: number
      question: PublicQuestion
      timer: Timer
      mine: { answer: Answer; locked: boolean } | null
    }
  | { name: 'reveal'; index: number; question: Question; result: RoundResult | null }
  | { name: 'leaderboard'; index: number; top: LeaderRow[] }
  /** A pause for the slideshow photos after round `index`; the phone points guests at the big screen. */
  | { name: 'break'; index: number }
  | PodiumStage
  | { name: 'kicked' }

export interface PlayerSnapshot {
  role: 'player'
  languages: Lang[]
  serverNow: number
  room: RoomCode
  rounds: RoundCounts
  me: Me
  stage: PlayerStage
}

export interface RevealPin {
  playerId: PlayerId
  name: string
  guess: LatLng
  points: number
}

export type ScreenStage =
  | { name: 'lobby'; names: string[] }
  | { name: 'question'; index: number; question: PublicQuestion; timer: Timer; answered: number }
  | {
      name: 'reveal'
      index: number
      question: Question
      /** Map rounds: every pin, closest first. Empty for choice rounds. */
      pins: RevealPin[]
      /** Choice rounds: how many picked each option. Empty for map rounds. */
      choiceCounts: number[]
      answered: number
    }
  | { name: 'leaderboard'; index: number; rows: LeaderRow[] }
  /**
   * The slideshow photos full screen after round `index`. `nth` counts breaks from 0, so each shows different
   * photos; `since` (server ms) and `slideMs` say which photo is up, so a reloaded screen lands on the same one.
   */
  | { name: 'break'; index: number; nth: number; since: number; slideMs: number }
  | PodiumStage

export interface ScreenSnapshot {
  role: 'screen'
  languages: Lang[]
  serverNow: number
  room: RoomCode
  joinUrl: string
  /** What the big screen shows. `stage` still says where the game is (the host needs it either way). */
  screen: ScreenMode
  rounds: RoundCounts
  players: number
  connected: number
  stage: ScreenStage
  /** When the game moves on by itself from a reveal, leaderboard, break or podium place; null if it will not. */
  autoStep: Timer | null
}

export interface AdminPlayerRow {
  /** The big screen's rank, so the host's list and the podium agree on ties. */
  rank: number
  id: PlayerId
  name: string
  lang: Lang
  connected: boolean
  score: number
  answeredCurrent: boolean
}

export interface AdminSnapshot extends Omit<ScreenSnapshot, 'role'> {
  role: 'admin'
  roster: AdminPlayerRow[]
  /** Titles in the admin's view only, so the host can see what is coming. */
  upcoming: { index: number; prompt: Question['prompt']; kind: Question['kind'] }[]
  auto: AutoSettings
}

// ---------- Socket.IO event maps ----------

export interface ServerToClientEvents {
  'player:snapshot': (s: PlayerSnapshot) => void
  'screen:snapshot': (s: ScreenSnapshot) => void
  'admin:snapshot': (s: AdminSnapshot) => void
}

export interface ClientToServerEvents {
  'player:join': (req: JoinRequest, ack: (res: JoinResponse) => void) => void
  'player:draft': (req: AnswerRequest) => void
  'player:submit': (req: AnswerRequest, ack: (res: Ack) => void) => void
  'player:lang': (req: { lang: Lang }) => void
  /** The guest chose "Leave game". In the lobby they are removed; mid-game they drop off the board. */
  'player:leave': (ack: (res: Ack) => void) => void
  'screen:watch': (req: { room: RoomCode }, ack: (res: Ack) => void) => void
  'admin:auth': (req: { password: string }, ack: (res: AdminAuthResponse) => void) => void
  'admin:watch': (req: { token: AdminToken }, ack: (res: Ack) => void) => void
  'admin:command': (req: { token: AdminToken; command: AdminCommand }, ack: (res: Ack) => void) => void
}

// ---------- HTTP API ----------

/**
 * Routes:
 *   GET  /api/config            → SiteConfig
 *   GET  /api/slideshow         → Presentation (shared/event.ts), or 204 for an unchanged ?since= version
 *   PUT /api/admin/slideshow, POST /api/admin/slideshow/photos, GET /api/admin/slideshow/originals (admin only)
 *   GET  /media/quiz/:file      game clue media, served only once its question has started
 *   GET  /media/slideshow/:file a slideshow photo, resized and stripped of metadata
 *   GET  /api/admin/quiz, PUT /api/admin/quiz, POST /api/admin/quiz/photos   the quiz editor (server/src/quiz-editor),
 *        admin only: header `x-admin-token`, issued by `admin:auth`
 */

/** Which map guests and the quiz editor use. The Google key is public by design: lock it to your own web address in the Google Cloud console. */
export const MapConfigSchema = z.discriminatedUnion('provider', [
  z.object({ provider: z.literal('osm') }),
  z.object({ provider: z.literal('google'), apiKey: z.string().min(1), mapId: z.string().min(1) }),
])
export type MapConfig = z.infer<typeof MapConfigSchema>

export interface SiteConfig {
  languages: Lang[]
  roomCode: RoomCode
  publicUrl: string
  map: MapConfig
  event: EventInfo
}
