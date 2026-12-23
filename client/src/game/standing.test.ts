import { describe, expect, it } from 'vitest'
import type { Me, PlayerId } from '../../../shared/protocol'
import { movement, standing } from './standing'

const rounds = { practice: 2, scored: 10 }
const me = (over: Partial<Me>): Me => ({
  id: 'p1' as PlayerId,
  name: 'Mei',
  lang: 'en',
  score: 0,
  rank: null,
  prevRank: null,
  lastPoints: null,
  gapAbove: null,
  gapBelow: null,
  ...over,
})

describe('standing', () => {
  it('after the first practice round says another follows, and shows the points that did not count', () => {
    expect(standing(me({ lastPoints: 850 }), 0, rounds)).toEqual({ kind: 'practice', more: true, lastPoints: 850 })
  })

  it('after the last practice round says practice is over', () => {
    expect(standing(me({ lastPoints: 0 }), 1, rounds)).toMatchObject({ kind: 'practice', more: false })
  })

  it('a quiz with no practice goes straight to places', () => {
    const s = standing(me({ rank: 3, score: 900, gapAbove: 10, gapBelow: 5 }), 0, { practice: 0, scored: 5 })
    expect(s.kind).toBe('ranked')
  })

  it('a scored round shows the place, the gain and the gaps to the places either side', () => {
    const s = standing(
      me({ rank: 7, prevRank: 9, score: 3270, lastPoints: 850, gapAbove: 123, gapBelow: 45 }),
      4,
      rounds,
    )
    expect(s).toEqual({
      kind: 'ranked',
      rank: 7,
      score: 3270,
      lastPoints: 850,
      movement: { kind: 'up', places: 2 },
      behind: { kind: 'points', points: 123, rank: 6 },
      ahead: { kind: 'points', points: 45, rank: 8 },
    })
  })

  it('at #1 there is nobody to be behind', () => {
    const s = standing(me({ rank: 1, prevRank: 1, score: 5000, gapAbove: null, gapBelow: 300 }), 5, rounds)
    expect(s).toMatchObject({
      behind: null,
      ahead: { kind: 'points', points: 300, rank: 2 },
      movement: { kind: 'same' },
    })
  })

  it('last place has nobody behind them', () => {
    const s = standing(me({ rank: 40, score: 10, gapAbove: 20, gapBelow: null }), 2, rounds)
    expect(s).toMatchObject({ behind: { kind: 'points', points: 20, rank: 39 }, ahead: null, movement: null })
  })

  it('level on points with a neighbour (lost on speed, or everyone still at 0) says so instead of "0 pts"', () => {
    const s = standing(me({ rank: 5, score: 0, gapAbove: 0, gapBelow: 0 }), 2, rounds)
    expect(s).toMatchObject({ behind: { kind: 'tied', rank: 4 }, ahead: { kind: 'tied', rank: 6 } })
  })

  it('without a rank yet (joined late) shows the score only', () => {
    expect(standing(me({ score: 0 }), 3, rounds)).toEqual({ kind: 'unranked', score: 0 })
  })
})

describe('movement', () => {
  it('compares the place before the round with now', () => {
    expect(movement(null, 4)).toBeNull()
    expect(movement(9, 4)).toEqual({ kind: 'up', places: 5 })
    expect(movement(2, 4)).toEqual({ kind: 'down', places: 2 })
    expect(movement(4, 4)).toEqual({ kind: 'same' })
  })
})
