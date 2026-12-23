import {
  PRIZE_RANKS,
  roundNumber,
  type LeaderRow,
  type PrizeRank,
  type RevealPin,
  type RoundCounts,
} from '../../../../shared/protocol'
import type { LatLng } from '../../../../shared/quiz'
import { distanceKm } from '../../../../shared/scoring'
import { podiumPlace, type PodiumPlace } from '../../game/round'
import { unwrapNear } from '../../maps/provider'

/** "https://www.example.com/play?room=1234" → "example.com/play". The room code is shown on its own. */
export function displayUrl(joinUrl: string): string {
  try {
    const url = new URL(joinUrl)
    const host = url.host.replace(/^www\./, '')
    const path = url.pathname.replace(/\/+$/, '')
    return host + path
  } catch {
    return joinUrl
  }
}

export interface Countdown {
  seconds: number
  /** 1 at the start, 0 at time up. */
  fraction: number
}

export function countdown(remainingMs: number, timeLimitSec: number): Countdown {
  const ms = Math.max(remainingMs, 0)
  return { seconds: Math.ceil(ms / 1000), fraction: Math.min(ms / (timeLimitSec * 1000), 1) }
}

export interface RankedPin extends RevealPin {
  km: number
}

/** Closest first. Computed here rather than trusting the order on the wire. */
export function rankPins(pins: RevealPin[], answer: LatLng): RankedPin[] {
  return pins.map((p) => ({ ...p, km: distanceKm(p.guess, answer) })).sort((a, b) => a.km - b.km)
}

export const LABELLED_PINS = 3

/**
 * The round's winners on the map: most points first. Anywhere in the right area scores full accuracy, so
 * points come down to speed, and the closest pin is not always the winner. Closer wins a tie.
 */
export function topPins(ranked: RankedPin[], n = LABELLED_PINS): RankedPin[] {
  return [...ranked].sort((a, b) => b.points - a.points || a.km - b.km).slice(0, n)
}
// A pin further than this multiple of the median distance is an outlier (a guess on the wrong
// continent) and would zoom the map out until every pin is a speck.
const OUTLIER_FACTOR = 2.5

/**
 * Points the reveal map should fit: the answer, the labelled pins and every pin that is not an
 * outlier. Longitudes are unwrapped next to the answer so a fit never spans the whole date line.
 */
export function fitPoints(ranked: RankedPin[], answer: LatLng, labelled = LABELLED_PINS): LatLng[] {
  if (ranked.length === 0) return [answer]
  const median = ranked[Math.floor((ranked.length - 1) / 2)]!.km
  const lastLabelled = ranked[Math.min(labelled, ranked.length) - 1]!.km
  const cutoff = Math.max(median * OUTLIER_FACTOR, lastLabelled)
  const kept = ranked.filter((p) => p.km <= cutoff)
  return [answer, ...kept.map((p) => unwrapNear(p.guess, answer))]
}

/** The reveal's opening close-up: the answer and the numbered guesses. */
export function closeUpPoints(ranked: RankedPin[], answer: LatLng, labelled = LABELLED_PINS): LatLng[] {
  return [answer, ...ranked.slice(0, labelled).map((p) => unwrapNear(p.guess, answer))]
}

/** Left to right: 4, 2, 1, 3, 5. 1st stands in the middle, and each lower place one step further out. */
const STAND_ORDER: readonly PrizeRank[] = [
  ...PRIZE_RANKS.filter((rank) => rank % 2 === 0).reverse(),
  ...PRIZE_RANKS.filter((rank) => rank % 2 === 1),
]

export function podiumStands(top: LeaderRow[], revealed: number): PodiumPlace[] {
  return STAND_ORDER.map((rank) => podiumPlace(top, rank, revealed))
}

export interface ChoiceBar {
  count: number
  /** Share of the largest count, for bar length. */
  fraction: number
  /** Share of all votes, 0..100. */
  percent: number
}

export function choiceBars(counts: number[], optionCount: number): ChoiceBar[] {
  const padded = Array.from({ length: optionCount }, (_, i) => Math.max(counts[i] ?? 0, 0))
  const max = Math.max(...padded, 0)
  const total = padded.reduce((a, b) => a + b, 0)
  return padded.map((count) => ({
    count,
    fraction: max > 0 ? count / max : 0,
    percent: total > 0 ? Math.round((count / total) * 100) : 0,
  }))
}

// ---------- Leaderboard ----------

/** What the leaderboard stage shows: a warm card after a practice round, standings after a scored one. */
export type BoardView = { kind: 'practice'; morePractice: boolean } | { kind: 'standings'; round: number; of: number }

export function boardView(index: number, rounds: RoundCounts): BoardView {
  const r = roundNumber(index, rounds)
  return r.practice ? { kind: 'practice', morePractice: r.n < r.of } : { kind: 'standings', round: r.n, of: r.of }
}

export const BOARD_SIZE = 10

export type Move = { kind: 'up'; n: number } | { kind: 'down'; n: number } | { kind: 'same' } | { kind: 'new' }

/** `new` when there is no earlier place to compare with: the first scored round, or a late joiner. */
export function move({ rank, prevRank }: LeaderRow): Move {
  if (prevRank === null) return { kind: 'new' }
  if (prevRank > rank) return { kind: 'up', n: prevRank - rank }
  if (prevRank < rank) return { kind: 'down', n: rank - prevRank }
  return { kind: 'same' }
}

export interface BoardRow {
  row: LeaderRow
  /** Slot on the board before and after this round, 0 = top. null = below the board. */
  from: number | null
  to: number | null
  prevScore: number
}

export interface Climber {
  row: LeaderRow
  places: number
}

export interface BoardMotion {
  /** Everyone who is on the board before or after, in final order then the ones leaving. */
  rows: BoardRow[]
  /** False in the first scored round: no earlier order to start from, so the board only counts up. */
  moves: boolean
  climber: Climber | null
  newLeader: LeaderRow | null
}

const byName = (a: LeaderRow, b: LeaderRow) => a.name.localeCompare(b.name) || a.playerId.localeCompare(b.playerId)
const prevScore = (r: LeaderRow) => r.score - r.gained

/** Ranks come from the server; ties fall back to score, then name, so the order never flickers between snapshots. */
export function boardMotion(rows: LeaderRow[], size = BOARD_SIZE): BoardMotion {
  const now = [...rows].sort((a, b) => a.rank - b.rank || b.score - a.score || byName(a, b))
  const moves = rows.some((r) => r.prevRank !== null)
  // A late joiner has no earlier place, so they sort after everyone who had one.
  const before = moves
    ? [...rows].sort(
        (a, b) => (a.prevRank ?? Infinity) - (b.prevRank ?? Infinity) || prevScore(b) - prevScore(a) || byName(a, b),
      )
    : now
  const slot = (order: LeaderRow[], r: LeaderRow) => {
    const i = order.indexOf(r)
    return i < size ? i : null
  }
  const board = [...now.slice(0, size), ...before.slice(0, size).filter((r) => now.indexOf(r) >= size)]
  return {
    rows: board.map((row) => ({ row, from: slot(before, row), to: slot(now, row), prevScore: prevScore(row) })),
    moves,
    climber: moves ? biggestClimber(now) : null,
    newLeader: moves ? newLeader(now) : null,
  }
}

/** The most places gained, across everyone (not only the top 10). A tie goes to the better place now. */
export function biggestClimber(rows: LeaderRow[]): Climber | null {
  let best: Climber | null = null
  for (const row of rows) {
    const m = move(row)
    if (m.kind !== 'up') continue
    if (!best || m.n > best.places || (m.n === best.places && row.rank < best.row.rank)) best = { row, places: m.n }
  }
  return best
}

/** The leader, if they were not already first before this round. */
export function newLeader(rows: LeaderRow[]): LeaderRow | null {
  const leader = rows.reduce<LeaderRow | null>((a, r) => (a === null || r.rank < a.rank ? r : a), null)
  if (!leader || !rows.some((r) => r.prevRank !== null)) return null
  return leader.prevRank === 1 ? null : leader
}

// ---------- Lobby ----------

export interface Bubble {
  name: string
  /** Stable while others join or leave: the name plus which copy of it this is. */
  key: string
  tint: number
}

export const BUBBLE_TINTS = 5

/** In join order, so a new guest pops in at the end and nobody else moves. */
export function lobbyBubbles(names: string[]): Bubble[] {
  const seen = new Map<string, number>()
  return names.map((name) => {
    const copy = seen.get(name) ?? 0
    seen.set(name, copy + 1)
    return { name, key: `${name}#${copy}`, tint: hash(name) % BUBBLE_TINTS }
  })
}

function hash(s: string): number {
  let h = 0
  for (const ch of s) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return h
}

// Bubble proportions, as multiples of the font size. They must match .scr-cloud in lobby.css.
const BUBBLE = { height: 1.7, padX: 0.75, gap: 0.4 }
const FONT_STEPS = [34, 31, 28, 26, 24, 22, 20, 19, 18, 17, 16, 15, 14, 13, 12]

/** Rough rendered width of a name in ems: wide for CJK and emoji, narrower for Latin letters. */
export function nameEms(name: string): number {
  let ems = 0
  for (const ch of name) ems += ch.codePointAt(0)! > 0x2e7f ? 1.05 : /[A-Z]/.test(ch) ? 0.68 : 0.56
  return ems
}

/**
 * The largest font size (design px) at which every name fits the area as wrapped rows of bubbles.
 * It lays the bubbles out the way flex-wrap would, so long names cost more room than short ones.
 * If even the smallest size overflows, the cloud clips the last row; the guest count above it stays true.
 */
export function bubbleFontSize(names: string[], area: { w: number; h: number }): number {
  for (const font of FONT_STEPS) {
    if (cloudHeight(names, font, area.w) <= area.h) return font
  }
  return FONT_STEPS[FONT_STEPS.length - 1]!
}

/** Height of the wrapped bubbles, in design px. */
export function cloudHeight(names: string[], font: number, width: number): number {
  const gap = BUBBLE.gap * font
  let rows = names.length > 0 ? 1 : 0
  let x = 0
  for (const name of names) {
    const w = Math.min((nameEms(name) + 2 * BUBBLE.padX) * font, width)
    if (x > 0 && x + gap + w > width) {
      rows++
      x = w
    } else {
      x += (x > 0 ? gap : 0) + w
    }
  }
  return rows * BUBBLE.height * font + Math.max(rows - 1, 0) * gap
}
