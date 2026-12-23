import { podiumDone, type LeaderRow, type PrizeRank } from '../../../../shared/protocol'
import type { PodiumPlace } from '../../game/round'
import { Bi, BiShared } from './Bi'
import { Flourish } from './Lobby'
import { podiumStands } from './logic'
import './standings.css'

const PLACE_KEY = {
  1: 'place1',
  2: 'place2',
  3: 'place3',
  4: 'place4',
  5: 'place5',
} as const satisfies Record<PrizeRank, string>

export function Podium({ revealed, top }: { revealed: number; top: LeaderRow[] }) {
  const champion = podiumDone(revealed) && top.length > 0
  return (
    <div className="scr-podium">
      {champion && <Petals />}
      <header className="scr-heading">
        <Bi k="podium" className="scr-heading__title" layout="inline" />
        <Flourish />
        <Bi k={champion ? 'thankYou' : 'drumroll'} className="scr-heading__sub" layout="inline" />
      </header>
      <div className="scr-podium__stands">
        {podiumStands(top, revealed).map((place) => (
          <div
            key={place.rank}
            className={`scr-stand scr-stand--${place.rank} ${place.kind === 'coming' ? '' : 'scr-stand--shown'}`}
          >
            <div className="scr-stand__who">
              <StandWho place={place} />
            </div>
            <div className="scr-stand__block">
              <span className="scr-stand__place">{place.rank}</span>
              <Bi k={PLACE_KEY[place.rank]} className="scr-stand__label" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function StandWho({ place }: { place: PodiumPlace }) {
  switch (place.kind) {
    case 'coming':
      return (
        <>
          <span className="scr-stand__mystery">?</span>
          <BiShared k="placeHidden" className="scr-stand__coming" />
        </>
      )
    case 'empty':
      return <span className="scr-stand__empty">—</span>
    case 'won':
      return (
        <>
          <span className="scr-stand__name">{place.row.name}</span>
          <span className="scr-stand__score">
            {place.row.score.toLocaleString()} <Bi k="pts" layout="inline" />
          </span>
        </>
      )
    default: {
      const exhaustive: never = place
      return exhaustive
    }
  }
}

const PETAL_COLORS = ['#f2c4cf', '#e4dcf3', '#faefc8', '#d7e8f5', '#f7dfe3', '#cfe3d4']

/** Soft falling petals for the champion. Positions are fixed so every render looks the same. */
function Petals() {
  return (
    <div className="scr-petals" aria-hidden>
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i}
          className="scr-petal"
          style={{
            left: `${(i * 37) % 100}%`,
            background: PETAL_COLORS[i % PETAL_COLORS.length],
            animationDelay: `${-((i * 1.3) % 9)}s`,
            animationDuration: `${8 + (i % 5) * 1.4}s`,
            scale: `${0.7 + (i % 4) * 0.2}`,
          }}
        />
      ))}
    </div>
  )
}
