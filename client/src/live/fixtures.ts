import type {
  AdminSnapshot,
  LeaderRow,
  Me,
  PlayerId,
  PlayerSnapshot,
  PlayerStage,
  RevealPin,
  RoomCode,
  RoundCounts,
  ScreenSnapshot,
  ScreenStage,
} from '../../../shared/protocol'
import { DEFAULT_AUTO, isPlaceRevealed, PRIZE_PLACES, toPublicQuestion } from '../../../shared/protocol'
import { practiceRounds, type ChoiceQuestion, type MapQuestion, type Question } from '../../../shared/quiz'
import { scoreChoice, scoreMap } from '../../../shared/scoring'
import { sampleQuiz } from '../../../server/src/sampleQuiz'

// Dev-only sample snapshots so every page renders without a server: add ?fixture=<stage> to the URL.
// Import this module only through `loadFixture` (dynamic import in dev) so it never ships in the build.
//
// The stages tell one game: a practice round (index 0), round 1 (map), round 2 (choice), then round 3 (map).
// `leaderboard` is the board after round 3, with real movement against the board after round 2. "Me" is
// Priya unless the stage name says otherwise.

export const FIXTURE_STAGES = [
  'lobby',
  /** The lobby with the big screen on the welcome scenes (event title and slideshow). */
  'welcome',
  'practice-question',
  'practice-reveal',
  /** Practice leaderboard: every score 0, no ranks yet; the screen shows "practice over". */
  'practice-leaderboard',
  'question-map',
  'question-choice',
  'paused',
  'reveal-map',
  'reveal-choice',
  /** After the first scored round: no movement yet (prevRank null). */
  'leaderboard-first',
  /** After round 3: Ahmad climbs 7 → 1 (new #1), Uncle Ben 10 → 6, Auntie Mei falls 1 → 5. Me: Priya, 3 → 2. */
  'leaderboard',
  /** Same board, seen by the new leader Ahmad: nobody above. */
  'leaderboard-leader',
  /** Same board, seen by 陈太太 in 11th, outside the top 5 the phone lists. */
  'leaderboard-low',
  /** The podium before any place is out. */
  'podium-start',
  /** 5th and 4th revealed, seen by the guest who came 4th. */
  'podium-fourth',
  /** Every place out, seen by the winner. */
  'podium-winner',
  /** Only three guests played: 4th and 5th stay empty. Me: the guest in 3rd. */
  'podium-few',
  'podium',
  'kicked',
] as const
export type FixtureStage = (typeof FIXTURE_STAGES)[number]

const room = '1234' as RoomCode
const now = Date.now()

const byId = (id: string) => sampleQuiz.questions.find((q) => q.id === id)
function mapRound(id: string): MapQuestion {
  const q = byId(id)
  if (q?.kind !== 'map') throw new Error(`sample quiz has no map round ${id}`)
  return q
}
function choiceRound(id: string): ChoiceQuestion {
  const q = byId(id)
  if (q?.kind !== 'choice') throw new Error(`sample quiz has no choice round ${id}`)
  return q
}
const indexOf = (q: Question) => sampleQuiz.questions.indexOf(q)
const practiceQ = mapRound('practice-merlion')
const round1Q = mapRound('first-meet')
const choiceQ = choiceRound('first-word')
const mapQ = mapRound('dream-trip')
const rounds: RoundCounts = {
  practice: practiceRounds(sampleQuiz.questions),
  scored: sampleQuiz.questions.length - practiceRounds(sampleQuiz.questions),
}

const NAMES = [
  'Auntie Mei',
  'Uncle Ben',
  '小明',
  'Priya',
  'Jon 🎉',
  'Grandma Lim',
  'Wei Jie',
  'Sarah',
  'Ahmad',
  '陈太太',
  'Daniel',
  'Hui Min',
]
const id = (i: number) => `p${i}` as PlayerId
const PRIYA = 3
const AHMAD = 8
const MRS_CHEN = 9

/** Rows ranked by score; `before` gives each player's score before the latest round, or null for the first one. */
function board(scores: number[], before: number[] | null): LeaderRow[] {
  const order = (values: number[]) => values.map((_, i) => i).sort((a, b) => values[b]! - values[a]! || a - b)
  const prevRank = before ? new Map(order(before).map((player, place) => [player, place + 1])) : null
  return order(scores).map((player, place) => ({
    rank: place + 1,
    playerId: id(player),
    name: NAMES[player]!,
    score: scores[player]!,
    prevRank: prevRank?.get(player) ?? null,
    gained: scores[player]! - (before?.[player] ?? 0),
  }))
}

/** The guest's own standing, read off a board the way the server does. */
function meOn(rows: LeaderRow[], player: number, lastPoints: number | null, podium = false): Me {
  const at = rows.findIndex((r) => r.playerId === id(player))
  const row = rows[at]!
  const above = podium ? undefined : rows[at - 1]
  const below = podium ? undefined : rows[at + 1]
  return {
    id: id(player),
    name: NAMES[player]!,
    lang: 'en',
    score: row.score,
    rank: row.rank,
    prevRank: row.prevRank,
    lastPoints,
    gapAbove: above ? above.score - row.score : null,
    gapBelow: below ? row.score - below.score : null,
  }
}

const unranked = (lastPoints: number | null): Me => ({
  id: id(PRIYA),
  name: NAMES[PRIYA]!,
  lang: 'en',
  score: 0,
  rank: null,
  prevRank: null,
  lastPoints,
  gapAbove: null,
  gapBelow: null,
})

// Round 3 is the dream-trip map round: guesses at chosen distances north of the answer, scored for real.
// null = no pin. Ben and Ahmad nail it; Jon and Hui Min miss the round.
const ROUND3_KM: (number | null)[] = [620, 1, 320, 150, null, 140, 390, 170, 0.5, 750, 480, null]
const ROUND3_MS = [21_000, 6000, 14_000, 9000, 0, 12_000, 18_000, 11_000, 4000, 30_000, 25_000, 0]
const round3 = ROUND3_KM.map((km, i) => {
  const guess = km === null ? null : { lat: mapQ.answer.lat + km / 111.2, lng: mapQ.answer.lng }
  return scoreMap(mapQ, guess, ROUND3_MS[i]!)
})
const round3Points = round3.map((r) => r.points)
const pins: RevealPin[] = round3
  .flatMap((r, i) =>
    r.kind === 'map' && r.guess
      ? [{ playerId: id(i), name: NAMES[i]!, guess: r.guess, points: r.points, km: r.distanceKm ?? 0 }]
      : [],
  )
  .sort((a, b) => a.km - b.km)
  .map(({ km: _km, ...pin }) => pin)

const AFTER_ROUND1 = [880, 930, 760, 690, 640, 730, 600, 665, 410, 380, 300, 0]
const ROUND2_CHOICE_MS = [6000, 5000, 7000, 4000, 9000, 8000, 10_000, 6500, 3000, 14_000, 12_000, 0]
const ROUND2_RIGHT = [true, false, true, true, true, false, true, true, true, true, true, false]
const round2Points = ROUND2_RIGHT.map((right, i) =>
  right ? scoreChoice(choiceQ, choiceQ.correctIndex, ROUND2_CHOICE_MS[i]!).points : 0,
)
const AFTER_ROUND2 = AFTER_ROUND1.map((s, i) => s + round2Points[i]!)
const AFTER_ROUND3 = AFTER_ROUND2.map((s, i) => s + round3Points[i]!)

const firstBoard = board(AFTER_ROUND1, null)
const secondBoard = board(AFTER_ROUND2, AFTER_ROUND1)
const movementBoard = board(AFTER_ROUND3, AFTER_ROUND2)
const practiceBoard: LeaderRow[] = NAMES.map((name, i) => ({
  rank: i + 1,
  playerId: id(i),
  name,
  score: 0,
  prevRank: null,
  gained: 0,
}))

const practiceResult = scoreMap(
  practiceQ,
  { lat: practiceQ.answer.lat + 0.004, lng: practiceQ.answer.lng - 0.003 },
  11_000,
)
const choiceResult = scoreChoice(choiceQ, choiceQ.correctIndex, ROUND2_CHOICE_MS[PRIYA]!)
const priyaRound3 = round3[PRIYA]!

const running = { kind: 'running' as const, deadline: now + 32_000 }
/** The guest whose row sits at `rank` on this board. */
const playerAt = (rows: LeaderRow[], rank: number) => NAMES.indexOf(rows[rank - 1]!.name)
const fewBoard = movementBoard.slice(0, 3)
/** The phone gets only the places already revealed, as the server sends them. */
const phonePodium = (rows: LeaderRow[], revealed: number): PlayerStage => ({
  name: 'podium',
  revealed,
  top: rows.slice(0, PRIZE_PLACES).filter((r) => isPlaceRevealed(r.rank, revealed)),
})
const screenPodium = (rows: LeaderRow[], revealed: number): ScreenStage => ({
  name: 'podium',
  revealed,
  top: rows.slice(0, PRIZE_PLACES),
})
const top = (rows: LeaderRow[]) => rows.slice(0, 10)
/** Phones list the top 5 (PHONE_TOP_ROWS on the server); the big screen the top 10. */
const phoneTop = (rows: LeaderRow[]) => rows.slice(0, 5)

const playerStages: Record<FixtureStage, { stage: PlayerStage; me: Me }> = {
  lobby: { stage: { name: 'lobby', playerCount: 47 }, me: unranked(null) },
  welcome: { stage: { name: 'lobby', playerCount: 47 }, me: unranked(null) },
  'practice-question': {
    stage: {
      name: 'question',
      index: indexOf(practiceQ),
      question: toPublicQuestion(practiceQ),
      timer: running,
      mine: null,
    },
    me: unranked(null),
  },
  'practice-reveal': {
    stage: { name: 'reveal', index: indexOf(practiceQ), question: practiceQ, result: practiceResult },
    me: unranked(practiceResult.points),
  },
  'practice-leaderboard': {
    stage: { name: 'leaderboard', index: indexOf(practiceQ), top: phoneTop(practiceBoard) },
    me: unranked(practiceResult.points),
  },
  'question-map': {
    stage: { name: 'question', index: indexOf(mapQ), question: toPublicQuestion(mapQ), timer: running, mine: null },
    me: meOn(secondBoard, PRIYA, choiceResult.points),
  },
  'question-choice': {
    stage: {
      name: 'question',
      index: indexOf(choiceQ),
      question: toPublicQuestion(choiceQ),
      timer: running,
      mine: { answer: { kind: 'choice', choice: 2 }, locked: false },
    },
    me: meOn(firstBoard, PRIYA, AFTER_ROUND1[PRIYA]!),
  },
  paused: {
    stage: {
      name: 'question',
      index: indexOf(mapQ),
      question: toPublicQuestion(mapQ),
      timer: { kind: 'paused', remainingMs: 18_000 },
      mine: null,
    },
    me: meOn(secondBoard, PRIYA, choiceResult.points),
  },
  'reveal-map': {
    stage: { name: 'reveal', index: indexOf(mapQ), question: mapQ, result: priyaRound3 },
    me: meOn(movementBoard, PRIYA, priyaRound3.points),
  },
  'reveal-choice': {
    stage: { name: 'reveal', index: indexOf(choiceQ), question: choiceQ, result: choiceResult },
    me: meOn(secondBoard, PRIYA, choiceResult.points),
  },
  'leaderboard-first': {
    stage: { name: 'leaderboard', index: indexOf(round1Q), top: phoneTop(firstBoard) },
    me: meOn(firstBoard, PRIYA, AFTER_ROUND1[PRIYA]!),
  },
  leaderboard: {
    stage: { name: 'leaderboard', index: indexOf(mapQ), top: phoneTop(movementBoard) },
    me: meOn(movementBoard, PRIYA, priyaRound3.points),
  },
  'leaderboard-leader': {
    stage: { name: 'leaderboard', index: indexOf(mapQ), top: phoneTop(movementBoard) },
    me: meOn(movementBoard, AHMAD, round3Points[AHMAD]!),
  },
  'leaderboard-low': {
    stage: { name: 'leaderboard', index: indexOf(mapQ), top: phoneTop(movementBoard) },
    me: meOn(movementBoard, MRS_CHEN, round3Points[MRS_CHEN]!),
  },
  'podium-start': {
    stage: phonePodium(movementBoard, 0),
    me: meOn(movementBoard, PRIYA, priyaRound3.points, true),
  },
  'podium-fourth': {
    stage: phonePodium(movementBoard, 2),
    me: meOn(movementBoard, playerAt(movementBoard, 4), null, true),
  },
  'podium-winner': {
    stage: phonePodium(movementBoard, PRIZE_PLACES),
    me: meOn(movementBoard, playerAt(movementBoard, 1), null, true),
  },
  'podium-few': {
    stage: phonePodium(fewBoard, PRIZE_PLACES),
    me: meOn(fewBoard, playerAt(fewBoard, 3), null, true),
  },
  podium: {
    stage: phonePodium(movementBoard, PRIZE_PLACES),
    me: meOn(movementBoard, PRIYA, priyaRound3.points, true),
  },
  kicked: { stage: { name: 'kicked' }, me: unranked(null) },
}

const screenStages: Record<FixtureStage, ScreenStage> = {
  lobby: { name: 'lobby', names: NAMES },
  welcome: { name: 'lobby', names: NAMES },
  'practice-question': {
    name: 'question',
    index: indexOf(practiceQ),
    question: toPublicQuestion(practiceQ),
    timer: running,
    answered: 58,
  },
  'practice-reveal': {
    name: 'reveal',
    index: indexOf(practiceQ),
    question: practiceQ,
    pins: NAMES.map((name, i) => {
      const guess = { lat: practiceQ.answer.lat + 0.003 * (i - 5), lng: practiceQ.answer.lng + 0.004 * ((i % 4) - 1) }
      return { playerId: id(i), name, guess, points: scoreMap(practiceQ, guess, 6000 + i * 1500).points }
    }).sort((a, b) => b.points - a.points),
    choiceCounts: [],
    answered: NAMES.length,
  },
  'practice-leaderboard': { name: 'leaderboard', index: indexOf(practiceQ), rows: top(practiceBoard) },
  'question-map': {
    name: 'question',
    index: indexOf(mapQ),
    question: toPublicQuestion(mapQ),
    timer: running,
    answered: 31,
  },
  'question-choice': {
    name: 'question',
    index: indexOf(choiceQ),
    question: toPublicQuestion(choiceQ),
    timer: running,
    answered: 12,
  },
  paused: {
    name: 'question',
    index: indexOf(mapQ),
    question: toPublicQuestion(mapQ),
    timer: { kind: 'paused', remainingMs: 18_000 },
    answered: 20,
  },
  'reveal-map': { name: 'reveal', index: indexOf(mapQ), question: mapQ, pins, choiceCounts: [], answered: pins.length },
  'reveal-choice': {
    name: 'reveal',
    index: indexOf(choiceQ),
    question: choiceQ,
    pins: [],
    choiceCounts: [9, 41, 22, 5],
    answered: 77,
  },
  'leaderboard-first': { name: 'leaderboard', index: indexOf(round1Q), rows: top(firstBoard) },
  leaderboard: { name: 'leaderboard', index: indexOf(mapQ), rows: top(movementBoard) },
  'leaderboard-leader': { name: 'leaderboard', index: indexOf(mapQ), rows: top(movementBoard) },
  'leaderboard-low': { name: 'leaderboard', index: indexOf(mapQ), rows: top(movementBoard) },
  'podium-start': screenPodium(movementBoard, 0),
  'podium-fourth': screenPodium(movementBoard, 2),
  'podium-winner': screenPodium(movementBoard, PRIZE_PLACES),
  'podium-few': screenPodium(fewBoard, PRIZE_PLACES),
  podium: screenPodium(movementBoard, PRIZE_PLACES),
  kicked: { name: 'lobby', names: NAMES },
}

export function playerFixture(stage: FixtureStage): PlayerSnapshot {
  return { role: 'player', serverNow: now, room, rounds, ...playerStages[stage] }
}

export function screenFixture(stage: FixtureStage): ScreenSnapshot {
  return {
    role: 'screen',
    serverNow: now,
    room,
    joinUrl: `${window.location.origin}/play?room=${room}`,
    screen: stage === 'welcome' ? 'welcome' : 'game',
    rounds,
    players: 82,
    connected: 79,
    stage: screenStages[stage],
    // Sample reveals count down the emcee's 30 seconds, 23 of them still to go.
    autoStep: screenStages[stage].name === 'reveal' ? { kind: 'running', deadline: now + 23_000 } : null,
  }
}

/** The board the host's player list follows at each stage. */
function rosterBoard(stage: FixtureStage): LeaderRow[] {
  switch (stage) {
    case 'lobby':
    case 'welcome':
    case 'kicked':
    case 'practice-question':
    case 'practice-reveal':
    case 'practice-leaderboard':
      return practiceBoard
    case 'question-choice':
    case 'leaderboard-first':
      return firstBoard
    case 'question-map':
    case 'paused':
    case 'reveal-choice':
      return secondBoard
    case 'reveal-map':
    case 'leaderboard':
    case 'leaderboard-leader':
    case 'leaderboard-low':
    case 'podium-start':
    case 'podium-fourth':
    case 'podium-winner':
    case 'podium':
      return movementBoard
    case 'podium-few':
      return fewBoard
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

export function adminFixture(stage: FixtureStage): AdminSnapshot {
  const screen = screenFixture(stage)
  const current = 'index' in screen.stage ? screen.stage.index : screen.stage.name === 'podium' ? Infinity : -1
  return {
    ...screen,
    role: 'admin',
    roster: rosterBoard(stage).map((row, i) => ({
      rank: row.rank,
      id: row.playerId,
      name: row.name,
      lang: i % 3 === 2 ? 'zh' : 'en',
      connected: row.name !== 'Jon 🎉',
      score: row.score,
      answeredCurrent: i % 4 !== 0,
    })),
    upcoming: sampleQuiz.questions
      .map((q, index) => ({ index, prompt: q.prompt, kind: q.kind }))
      .filter((q) => q.index > current),
    auto: DEFAULT_AUTO,
    autoStep: null,
  }
}
