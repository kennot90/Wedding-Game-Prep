import { roundNumber, type RoundCounts } from '../../../../shared/protocol'
import { Bi } from './Bi'

export function RoundPill({ index, rounds }: { index: number; rounds: RoundCounts }) {
  const { practice, n, of } = roundNumber(index, rounds)
  return (
    <span className={`scr-round ${practice ? 'scr-round--practice' : ''}`}>
      <Bi k={practice ? 'practiceRound' : 'round'} vars={{ n, total: of }} layout="inline" />
    </span>
  )
}
