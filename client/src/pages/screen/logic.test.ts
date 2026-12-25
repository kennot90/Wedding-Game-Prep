import { describe, expect, it } from 'vitest'
import type { LeaderRow, PlayerId, RevealPin } from '../../../../shared/protocol'
import {
  biggestClimber,
  boardMotion,
  boardView,
  bubbleFontSize,
  cloudHeight,
  choiceBars,
  closeUpPoints,
  countdown,
  displayUrl,
  fitPoints,
  lobbyBubbles,
  move,
  newLeader,
  podiumStands,
  rankPins,
  topPins,
} from './logic'

const pin = (name: string, lat: number, lng: number): RevealPin => ({
  playerId: name as PlayerId,
  name,
  guess: { lat, lng },
  points: 0,
})
const row = (rank: number): LeaderRow => ({
  rank,
  playerId: `p${rank}` as PlayerId,
  name: `Guest ${rank}`,
  score: 100 - rank,
  prevRank: null,
  gained: 0,
})

describe('displayUrl', () => {
  it('drops the scheme, www, query and trailing slash', () => {
    expect(displayUrl('https://www.example.org/play/?room=1234')).toBe('example.org/play')
    expect(displayUrl('http://localhost:5103/play?room=1234')).toBe('localhost:5103/play')
  })
  it('returns anything unparseable as it is', () => {
    expect(displayUrl('not a url')).toBe('not a url')
  })
})

describe('countdown', () => {
  it('rounds seconds up so the ring never shows 0 while time is left', () => {
    expect(countdown(4_001, 20)).toEqual({ seconds: 5, fraction: 4_001 / 20_000 })
    expect(countdown(0, 20)).toEqual({ seconds: 0, fraction: 0 })
  })
  it('clamps a late snapshot and a clock skew', () => {
    expect(countdown(-50, 20).seconds).toBe(0)
    expect(countdown(25_000, 20).fraction).toBe(1)
  })
})

describe('rankPins', () => {
  it('orders by distance to the answer, not by the order received', () => {
    const answer = { lat: 1.28, lng: 103.86 }
    const ranked = rankPins([pin('far', 1.4, 103.9), pin('near', 1.281, 103.86), pin('mid', 1.3, 103.86)], answer)
    expect(ranked.map((p) => p.name)).toEqual(['near', 'mid', 'far'])
    expect(ranked[0]!.km).toBeLessThan(0.2)
  })
})

describe('fitPoints', () => {
  const paris = { lat: 48.86, lng: 2.29 }

  it('is just the answer when nobody pinned', () => {
    expect(fitPoints([], paris)).toEqual([paris])
  })

  it('keeps the answer and every pin when there are only a few', () => {
    const ranked = rankPins([pin('a', 48.9, 2.3), pin('b', 50, 4)], paris)
    expect(fitPoints(ranked, paris)).toHaveLength(3)
  })

  it('drops a guess on the wrong continent so the crowd stays readable', () => {
    const europe = Array.from({ length: 20 }, (_, i) => pin(`g${i}`, 47 + (i % 5), 1 + (i % 4)))
    const ranked = rankPins([...europe, pin('singapore', 1.35, 103.8), pin('new york', 40.7, -74)], paris)
    const fit = fitPoints(ranked, paris)
    expect(fit).toHaveLength(21)
    expect(fit.some((p) => p.lng > 100 || p.lng < -50)).toBe(false)
  })

  it('always keeps the three labelled pins even when they are the far ones', () => {
    const ranked = rankPins([pin('a', 10, 10), pin('b', -10, 40), pin('c', 60, 100)], paris)
    expect(fitPoints(ranked, paris)).toHaveLength(4)
  })

  it('unwraps longitudes across the date line next to the answer', () => {
    const fiji = { lat: -17.7, lng: 178 }
    const ranked = rankPins([pin('east', -17.5, -179.5)], fiji)
    expect(fitPoints(ranked, fiji)[1]!.lng).toBeCloseTo(180.5)
  })
})

describe('closeUpPoints', () => {
  it('is the answer and the three closest guesses, nearest first', () => {
    const paris = { lat: 48.86, lng: 2.29 }
    const ranked = rankPins([pin('far', 50, 10), pin('a', 48.9, 2.3), pin('b', 48.8, 2.2), pin('c', 49, 2.5)], paris)
    expect(closeUpPoints(ranked, paris)).toEqual([
      paris,
      ...['a', 'b', 'c'].map((n) => ranked.find((p) => p.name === n)!.guess),
    ])
  })
})

describe('podiumStands', () => {
  const show = (rows: LeaderRow[], revealed: number) =>
    podiumStands(rows, revealed).map((p) => `${p.rank}:${p.kind === 'won' ? p.row.name : p.kind}`)

  it('stands 4, 2, 1, 3, 5 left to right and reveals from 5th place up', () => {
    const top = [1, 2, 3, 4, 5].map(row)
    expect(show([], 0)).toEqual(['4:coming', '2:coming', '1:coming', '3:coming', '5:coming'])
    expect(show(top.slice(3), 2)).toEqual(['4:Guest 4', '2:coming', '1:coming', '3:coming', '5:Guest 5'])
    expect(show(top.slice(1), 4)).toEqual(['4:Guest 4', '2:Guest 2', '1:coming', '3:Guest 3', '5:Guest 5'])
    expect(show(top, 5)).toEqual(['4:Guest 4', '2:Guest 2', '1:Guest 1', '3:Guest 3', '5:Guest 5'])
  })
  it('shows a revealed place as empty when fewer guests played than there are prizes', () => {
    expect(show([1, 2, 3].map(row), 5)).toEqual(['4:empty', '2:Guest 2', '1:Guest 1', '3:Guest 3', '5:empty'])
    expect(show([row(1)], 5)).toEqual(['4:empty', '2:empty', '1:Guest 1', '3:empty', '5:empty'])
  })
})

describe('choiceBars', () => {
  it('scales bars to the most picked option and percentages to all votes', () => {
    expect(choiceBars([9, 41, 22, 5], 4).map((b) => [b.fraction, b.percent])).toEqual([
      [9 / 41, 12],
      [1, 53],
      [22 / 41, 29],
      [5 / 41, 6],
    ])
  })
  it('handles a round with no votes and missing counts', () => {
    expect(choiceBars([], 3)).toEqual([
      { count: 0, fraction: 0, percent: 0 },
      { count: 0, fraction: 0, percent: 0 },
      { count: 0, fraction: 0, percent: 0 },
    ])
  })
})

describe('boardView', () => {
  const rounds = { practice: 2, scored: 8 }
  it('shows a practice card after each practice round, saying whether more practice follows', () => {
    expect(boardView(0, rounds)).toEqual({ kind: 'practice', morePractice: true })
    expect(boardView(1, rounds)).toEqual({ kind: 'practice', morePractice: false })
  })
  it('numbers scored rounds from 1 after the practice rounds', () => {
    expect(boardView(2, rounds)).toEqual({ kind: 'standings', round: 1, of: 8 })
    expect(boardView(9, rounds)).toEqual({ kind: 'standings', round: 8, of: 8 })
    expect(boardView(0, { practice: 0, scored: 5 })).toEqual({ kind: 'standings', round: 1, of: 5 })
  })
})

/** Players listed in their new order; `prev` is each one's place before the round. */
const standings = (prev: (number | null)[], gained = 100): LeaderRow[] =>
  prev.map((prevRank, i) => ({
    rank: i + 1,
    playerId: `p${i}` as PlayerId,
    name: `Guest ${i}`,
    score: 10_000 - i * 100,
    prevRank,
    gained,
  }))

describe('move', () => {
  it('reads places gained, lost or kept, and nothing to compare for a first round', () => {
    const [a, b, c, d] = standings([3, 1, 3, null])
    expect(move(a!)).toEqual({ kind: 'up', n: 2 })
    expect(move(b!)).toEqual({ kind: 'down', n: 1 })
    expect(move(c!)).toEqual({ kind: 'same' })
    expect(move(d!)).toEqual({ kind: 'new' })
  })
})

describe('boardMotion', () => {
  it('starts from the previous order and ends in the new one', () => {
    const motion = boardMotion(standings([2, 3, 1]))
    expect(motion.moves).toBe(true)
    expect(motion.rows.map((r) => [r.row.name, r.from, r.to])).toEqual([
      ['Guest 0', 1, 0],
      ['Guest 1', 2, 1],
      ['Guest 2', 0, 2],
    ])
  })

  it('counts up from the score before this round', () => {
    const row = boardMotion(standings([1], 250)).rows[0]!
    expect(row.prevScore).toBe(row.row.score - 250)
  })

  it('slides guests onto and off the top 10 from below the board', () => {
    // Guest 0 jumps from 12th to 1st; whoever was 10th before drops to 11th.
    const prev = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    const rows = boardMotion(standings(prev)).rows
    expect(rows).toHaveLength(11)
    const by = (name: string) => rows.find((r) => r.row.name === name)!
    expect([by('Guest 0').from, by('Guest 0').to]).toEqual([null, 0])
    expect([by('Guest 10').from, by('Guest 10').to]).toEqual([9, null])
    expect(rows.some((r) => r.row.name === 'Guest 11')).toBe(false)
  })

  it('keeps every row in place in the first scored round', () => {
    const motion = boardMotion(standings([null, null, null]))
    expect(motion.moves).toBe(false)
    expect(motion.rows.every((r) => r.from === r.to)).toBe(true)
    expect(motion.climber).toBeNull()
    expect(motion.newLeader).toBeNull()
  })

  it('puts a late joiner below everyone who had a place before', () => {
    const rows = boardMotion(standings([null, 1, 2])).rows
    expect(rows.map((r) => [r.row.name, r.from])).toEqual([
      ['Guest 0', 2],
      ['Guest 1', 0],
      ['Guest 2', 1],
    ])
  })
})

describe('biggestClimber', () => {
  it('finds the biggest jump anywhere in the field, even outside the top 10', () => {
    const prev = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 25, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]
    const climber = biggestClimber(standings(prev))
    expect(climber?.row.name).toBe('Guest 11')
    expect(climber?.places).toBe(13)
  })
  it('breaks a tie by the better place now', () => {
    expect(biggestClimber(standings([3, 4, 1, 2]))?.row.name).toBe('Guest 0')
  })
  it('is nobody when no one went up', () => {
    expect(biggestClimber(standings([1, 2, 3]))).toBeNull()
    expect(biggestClimber(standings([null, null]))).toBeNull()
  })
})

describe('newLeader', () => {
  it('is the leader when they were not first before', () => {
    expect(newLeader(standings([2, 1]))?.name).toBe('Guest 0')
    expect(newLeader(standings([1, 2]))).toBeNull()
  })
  it('is nobody in the first scored round', () => {
    expect(newLeader(standings([null, null]))).toBeNull()
  })
  it('counts a late joiner who went straight to the top', () => {
    expect(newLeader(standings([null, 1]))?.name).toBe('Guest 0')
  })
})

describe('lobbyBubbles', () => {
  it('keeps join order and keys that survive others joining and leaving', () => {
    const before = lobbyBubbles(['Mei', 'Ben', 'Priya'])
    const after = lobbyBubbles(['Mei', 'Priya', '小明'])
    expect(after.map((b) => b.name)).toEqual(['Mei', 'Priya', '小明'])
    expect(after[1]!.key).toBe(before[2]!.key)
    expect(after[1]!.tint).toBe(before[2]!.tint)
  })
  it('keeps two guests with the same name apart', () => {
    const keys = lobbyBubbles(['Sarah', 'Sarah']).map((b) => b.key)
    expect(new Set(keys).size).toBe(2)
  })
})

describe('bubbleFontSize', () => {
  const area = { w: 970, h: 600 }
  const guests = (n: number, name: (i: number) => string) => Array.from({ length: n }, (_, i) => name(i))

  it('uses big bubbles for a handful of guests', () => {
    expect(
      bubbleFontSize(
        guests(8, (i) => `Guest ${i}`),
        area,
      ),
    ).toBe(34)
  })
  it('shrinks as the room fills, never growing with more names', () => {
    const sizes = [10, 40, 80, 120].map((n) =>
      bubbleFontSize(
        guests(n, (i) => `Auntie ${i}`),
        area,
      ),
    )
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes)
    expect(sizes[3]).toBeLessThan(sizes[0]!)
  })
  it('fits 120 guests with the longest allowed Latin names, or short Chinese names, at a readable size', () => {
    const fits = (names: string[]) => {
      const font = bubbleFontSize(names, area)
      return { font, fits: cloudHeight(names, font, area.w) <= area.h }
    }
    const latin = fits(guests(120, (i) => `Grandma Lim ${String(i).padStart(4, '0')}`))
    expect(latin.fits).toBe(true)
    expect(latin.font).toBeGreaterThanOrEqual(14)
    const chinese = fits(guests(120, (i) => `陈太太${i}`))
    expect(chinese.fits).toBe(true)
    expect(chinese.font).toBeGreaterThanOrEqual(18)
  })
  it('lets long names take more room than short ones', () => {
    const short = bubbleFontSize(
      guests(100, () => 'Ben'),
      area,
    )
    const long = bubbleFontSize(
      guests(100, () => 'Benjamin Tan Wei'),
      area,
    )
    expect(long).toBeLessThan(short)
  })
})

describe('topPins', () => {
  it('ranks the round by points, so a quicker pin in the right area beats a slower, closer one', () => {
    const at = (name: string, km: number, points: number) => ({ ...pin(name, 0, 0), points, km })
    const top = topPins([
      at('Close but slow', 3, 910),
      at('Quick', 12, 962),
      at('Far', 900, 120),
      at('Also quick', 41, 874),
    ])
    expect(top.map((p) => p.name)).toEqual(['Quick', 'Close but slow', 'Also quick'])
  })

  it('breaks a points tie by distance', () => {
    const at = (name: string, km: number) => ({ ...pin(name, 0, 0), points: 500, km })
    expect(topPins([at('B', 9), at('A', 2)]).map((p) => p.name)).toEqual(['A', 'B'])
  })
})
