import { roundNumber, type Me, type RoundCounts } from '../../../shared/protocol'

// Where this guest stands on the leaderboard stage, decided once so the screen only lays it out.

export type Movement = { kind: 'up'; places: number } | { kind: 'down'; places: number } | { kind: 'same' }

/** The neighbours are named by place only, never by name, so the podium stays a surprise. Level on points is its own case: "0 pts behind" reads as a mistake. */
export type Gap = { kind: 'points'; points: number; rank: number } | { kind: 'tied'; rank: number }

export type Standing =
  /** After a warm-up round: nobody has a place yet. `more` says another practice round follows. */
  | { kind: 'practice'; more: boolean; lastPoints: number | null }
  | { kind: 'unranked'; score: number }
  | {
      kind: 'ranked'
      rank: number
      score: number
      lastPoints: number | null
      movement: Movement | null
      /** null at #1. */
      behind: Gap | null
      ahead: Gap | null
    }

export function standing(me: Me, index: number, rounds: RoundCounts): Standing {
  const round = roundNumber(index, rounds)
  if (round.practice) return { kind: 'practice', more: round.n < round.of, lastPoints: me.lastPoints }
  if (me.rank === null) return { kind: 'unranked', score: me.score }
  return {
    kind: 'ranked',
    rank: me.rank,
    score: me.score,
    lastPoints: me.lastPoints,
    movement: movement(me.prevRank, me.rank),
    behind: me.rank > 1 && me.gapAbove !== null ? gap(me.gapAbove, me.rank - 1) : null,
    ahead: me.gapBelow !== null ? gap(me.gapBelow, me.rank + 1) : null,
  }
}

function gap(points: number, rank: number): Gap {
  return points === 0 ? { kind: 'tied', rank } : { kind: 'points', points, rank }
}

export function movement(prevRank: number | null, rank: number): Movement | null {
  if (prevRank === null) return null
  if (prevRank > rank) return { kind: 'up', places: prevRank - rank }
  if (prevRank < rank) return { kind: 'down', places: rank - prevRank }
  return { kind: 'same' }
}
