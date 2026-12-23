import { useEffect, useState, type CSSProperties } from 'react'
import type { LeaderRow, RoundCounts } from '../../../../shared/protocol'
import { Bi, BiShared } from './Bi'
import { Flourish } from './Lobby'
import { boardMotion, boardView, move, type BoardRow, type Climber } from './logic'
import './standings.css'
import './leaderboard.css'

// The room watches the change: the board opens in the previous order with the previous scores, then
// the scores count up and the rows slide to their new places. Everything settles within about 3 s.
const SLIDE_AT_MS = 1000
const COUNT_MS = 1400
const SETTLED_AT_MS = SLIDE_AT_MS + COUNT_MS
const ROWS_PER_COLUMN = 5

type Phase = 'before' | 'moving' | 'settled'

export function Leaderboard({ index, rounds, rows }: { index: number; rounds: RoundCounts; rows: LeaderRow[] }) {
  const view = boardView(index, rounds)
  switch (view.kind) {
    case 'practice':
      return <PracticeCard morePractice={view.morePractice} />
    case 'standings':
      return <Standings round={view.round} of={view.of} rows={rows} />
    default: {
      const _exhaustive: never = view
      return _exhaustive
    }
  }
}

function PracticeCard({ morePractice }: { morePractice: boolean }) {
  return (
    <div className="scr-practice">
      <div className="scr-practice__card">
        <BiShared k={morePractice ? 'practiceNextTitle' : 'practiceOverTitle'} className="scr-practice__title" />
        <Flourish />
        <BiShared k={morePractice ? 'practiceNextBody' : 'practiceOverBody'} className="scr-practice__body" />
      </div>
    </div>
  )
}

function Standings({ round, of, rows }: { round: number; of: number; rows: LeaderRow[] }) {
  const motion = boardMotion(rows)
  const { phase, progress } = useTimeline()
  const settled = phase === 'settled'
  const callouts = motion.climber !== null || motion.newLeader !== null
  return (
    <div className={`scr-board ${callouts ? 'scr-board--callouts' : ''}`}>
      <div className="scr-board__top">
        <header className="scr-heading">
          <Bi k="leaderboard" className="scr-heading__title" layout="inline" />
          <Flourish />
          <Bi k="afterRound" vars={{ n: round, total: of }} className="scr-heading__sub" layout="inline" />
        </header>
        {callouts && (
          <div className="scr-board__callouts">
            {motion.climber && <ClimberCallout climber={motion.climber} shown={settled} />}
            {motion.newLeader && <LeaderCallout leader={motion.newLeader} shown={settled} />}
          </div>
        )}
      </div>
      {rows.length === 0 ? (
        <Bi k="noScores" className="scr-empty" />
      ) : (
        <ol className="scr-lb">
          {motion.rows.map((b) => (
            <Row
              key={b.row.playerId}
              board={b}
              phase={phase}
              progress={progress}
              showMove={settled && motion.moves}
              order={b.from ?? b.to ?? 0}
            />
          ))}
        </ol>
      )}
    </div>
  )
}

interface RowProps {
  board: BoardRow
  phase: Phase
  progress: number
  showMove: boolean
  order: number
}

function Row({ board: { row, from, to, prevScore }, phase, progress, showMove, order }: RowProps) {
  const before = phase === 'before'
  const slot = before ? from : to
  // Off the board: just below the bottom of the column it is coming from or going to.
  const anchor = slot ?? (before ? to : from) ?? 0
  // Before the slide a row shows the place it starts in (a late joiner has no earlier rank of its own).
  const rank = before && from !== null ? from + 1 : row.rank
  const m = move(row)
  const style: CSSProperties & Record<'--col' | '--row', number> = {
    '--col': Math.floor(anchor / ROWS_PER_COLUMN),
    '--row': slot === null ? ROWS_PER_COLUMN : anchor % ROWS_PER_COLUMN,
    animationDelay: `${0.04 * order}s`,
    zIndex: m.kind === 'up' ? 2 : 1,
  }
  const score = Math.round(prevScore + row.gained * easeOut(progress))
  return (
    <li
      className={`scr-row ${rank <= 3 ? `scr-row--top${rank}` : ''} ${slot === null ? 'scr-row--off' : ''}`}
      style={style}
    >
      <span className="scr-row__rank">{rank}</span>
      <span className="scr-row__name">{row.name}</span>
      {m.kind !== 'new' && (
        <span className={`scr-row__move scr-row__move--${m.kind} ${showMove ? 'scr-row__move--shown' : ''}`}>
          {m.kind === 'up' ? `▲${m.n}` : m.kind === 'down' ? `▼${m.n}` : '–'}
        </span>
      )}
      <span className="scr-row__score">
        <span className="scr-row__total">{score.toLocaleString()}</span>
        <span className="scr-row__gained">+{row.gained.toLocaleString()}</span>
      </span>
    </li>
  )
}

function ClimberCallout({ climber, shown }: { climber: Climber; shown: boolean }) {
  return (
    <aside className={`scr-callout scr-callout--climber ${shown ? 'scr-callout--shown' : ''}`}>
      <BiShared k="biggestClimber" className="scr-callout__label" layout="inline" />
      <span className="scr-callout__who">
        <span className="scr-callout__name">{climber.row.name}</span>
        <span className="scr-callout__up">▲{climber.places}</span>
      </span>
    </aside>
  )
}

function LeaderCallout({ leader, shown }: { leader: LeaderRow; shown: boolean }) {
  return (
    <aside className={`scr-callout scr-callout--leader ${shown ? 'scr-callout--shown' : ''}`}>
      <BiShared k="newLeader" className="scr-callout__label" layout="inline" />
      <span className="scr-callout__who">
        <span className="scr-callout__name">{leader.name}</span>
      </span>
    </aside>
  )
}

const easeOut = (t: number) => 1 - (1 - t) ** 3

/** Wall-clock driven, so a throttled frame or a re-render never replays or skips the sequence. */
function useTimeline(): { phase: Phase; progress: number } {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [elapsed, setElapsed] = useState(reduced ? SETTLED_AT_MS : 0)
  useEffect(() => {
    if (reduced) return
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const t = now - start
      setElapsed(t)
      if (t < SETTLED_AT_MS) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [reduced])
  const phase: Phase = elapsed < SLIDE_AT_MS ? 'before' : elapsed < SETTLED_AT_MS ? 'moving' : 'settled'
  return { phase, progress: Math.min(Math.max((elapsed - SLIDE_AT_MS) / COUNT_MS, 0), 1) }
}
