import { useState } from 'react'
import { t, type StringKey } from '../../../../shared/i18n'
import {
  podiumDone,
  roundNumber,
  type LeaderRow,
  type Me,
  type PlayerSnapshot,
  type PrizeRank,
  type RoundCounts,
} from '../../../../shared/protocol'
import type { Lang } from '../../../../shared/quiz'
import { myPrize, podiumPlaces, showMyFinalRank, type PodiumPlace } from '../../game/round'
import { standing, type Gap, type Movement, type Standing } from '../../game/standing'
import { BreakScreen } from './BreakScreen'
import { RoundScreen } from './RoundScreen'
import type { GuestActions } from './useGuestSession'

interface Props {
  snapshot: PlayerSnapshot
  offsetMs: number
  lang: Lang
  connected: boolean
  actions: GuestActions
  onLeave: () => void
}

/** Renders whatever the server says this guest should see now. */
export function GameScreen({ snapshot, offsetMs, lang, connected, actions, onLeave }: Props) {
  const { stage, me } = snapshot
  switch (stage.name) {
    case 'lobby':
      return <Lobby me={me} playerCount={stage.playerCount} lang={lang} onLeave={onLeave} />
    case 'question':
    case 'reveal':
      return (
        <RoundScreen
          key={`${stage.index}:${stage.question.id}`}
          stage={stage}
          rounds={snapshot.rounds}
          offsetMs={offsetMs}
          lang={lang}
          connected={connected}
          actions={actions}
        />
      )
    case 'leaderboard':
      return <Leaderboard me={me} top={stage.top} index={stage.index} rounds={snapshot.rounds} lang={lang} />
    case 'break':
      return <BreakScreen me={me} index={stage.index} rounds={snapshot.rounds} lang={lang} />
    case 'podium':
      return <Podium me={me} top={stage.top} revealed={stage.revealed} lang={lang} />
    case 'kicked':
      return <Kicked lang={lang} />
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

function Lobby(props: { me: Me; playerCount: number; lang: Lang; onLeave: () => void }) {
  const { me, playerCount, lang, onLeave } = props
  const [confirming, setConfirming] = useState(false)
  return (
    <main className="play__body">
      <section className="play-card play-card--center">
        <div className="play-rings" aria-hidden />
        <h1 className="play-title">{t(lang, 'lobbyTitle')}</h1>
        <p className="play-lobby__name">{me.name}</p>
        <p className="play-lead">{t(lang, 'lobbyBody')}</p>
        <p className="play-count">
          <span className="play-count__n">{playerCount}</span>
          <span className="play-count__label">{t(lang, 'playersJoined')}</span>
        </p>
      </section>
      {confirming ? (
        <section className="play-leave play-leave--confirm" role="alertdialog" aria-labelledby="play-leave-q">
          <p id="play-leave-q" className="play-leave__question">
            {t(lang, 'leaveConfirm')}
          </p>
          <button type="button" className="button play-leave__yes" onClick={onLeave}>
            {t(lang, 'leaveGame')}
          </button>
          <button type="button" className="button play-leave__no" onClick={() => setConfirming(false)} autoFocus>
            {t(lang, 'leaveCancel')}
          </button>
        </section>
      ) : (
        <button type="button" className="play-leave__link" onClick={() => setConfirming(true)}>
          {t(lang, 'leaveGame')}
        </button>
      )}
    </main>
  )
}

function Leaderboard(props: { me: Me; top: LeaderRow[]; index: number; rounds: RoundCounts; lang: Lang }) {
  const { me, top, index, rounds, lang } = props
  const mine = standing(me, index, rounds)
  if (mine.kind === 'practice') return <PracticeOver standing={mine} lang={lang} />
  const round = roundNumber(index, rounds)
  return (
    <main className="play__body">
      <section className="play-card">
        <p className="play-eyebrow">{t(lang, 'afterRound', { n: round.n, total: round.of })}</p>
        <MyStanding standing={mine} lang={lang} />
        <h2 className="play-subtitle">{t(lang, 'leaderboard')}</h2>
        <ol className="play-ranks">
          {top.map((row) => (
            <RankRow key={row.playerId} row={row} isMe={row.playerId === me.id} lang={lang} />
          ))}
        </ol>
        <p className="play-lead">{t(lang, 'watchScreen')}</p>
      </section>
    </main>
  )
}

function PracticeOver({ standing, lang }: { standing: Extract<Standing, { kind: 'practice' }>; lang: Lang }) {
  return (
    <main className="play__body">
      <section className="play-card play-card--center play-practice">
        <div className="play-rings" aria-hidden />
        <h1 className="play-title">{t(lang, standing.more ? 'practiceNextTitle' : 'practiceOverTitle')}</h1>
        <p className="play-practice__body">{t(lang, standing.more ? 'practiceNextBody' : 'practiceOverBody')}</p>
        {standing.lastPoints !== null && (
          <p className="play-practice__points">
            <span className="play-practice__gain">
              {t(lang, 'thisRound', { points: standing.lastPoints.toLocaleString() })}
            </span>
            <span className="play-practice__note">{t(lang, 'practiceNoCount')}</span>
          </p>
        )}
        <p className="play-lead">{t(lang, 'watchScreen')}</p>
      </section>
    </main>
  )
}

/** Your own line, first and biggest: place, total, how you moved, and how close the places either side are. */
function MyStanding({ standing, lang }: { standing: Exclude<Standing, { kind: 'practice' }>; lang: Lang }) {
  const score = t(lang, 'points', { points: standing.score.toLocaleString() })
  if (standing.kind === 'unranked')
    return (
      <div className="play-me">
        <p className="play-me__place">{t(lang, 'notRankedYet')}</p>
        <p className="play-me__score">{score}</p>
      </div>
    )
  return (
    <div className="play-me">
      <div className="play-me__head">
        <p className="play-me__place">{t(lang, 'yourRank', { rank: standing.rank })}</p>
        {standing.movement && <MovementChip movement={standing.movement} lang={lang} />}
      </div>
      <p className="play-me__score">
        {score}
        {standing.lastPoints !== null && (
          <span className={`play-me__gain${standing.lastPoints > 0 ? '' : ' play-me__gain--none'}`}>
            {t(lang, 'thisRound', { points: standing.lastPoints.toLocaleString() })}
          </span>
        )}
      </p>
      <ul className="play-me__gaps">
        {standing.rank === 1 && <li className="play-me__gap play-me__gap--lead">{t(lang, 'inTheLead')}</li>}
        {standing.behind && <li className="play-me__gap">{gapText(standing.behind, 'ptsBehind', lang)}</li>}
        {standing.ahead && <li className="play-me__gap">{gapText(standing.ahead, 'ptsAhead', lang)}</li>}
      </ul>
    </div>
  )
}

function gapText(gap: Gap, key: 'ptsBehind' | 'ptsAhead', lang: Lang): string {
  switch (gap.kind) {
    case 'points':
      return t(lang, key, { points: gap.points.toLocaleString(), rank: gap.rank })
    case 'tied':
      return t(lang, 'tiedWith', { rank: gap.rank })
    default: {
      const _exhaustive: never = gap
      return _exhaustive
    }
  }
}

function MovementChip({ movement, lang }: { movement: Movement; lang: Lang }) {
  switch (movement.kind) {
    case 'up':
      return (
        <span className="play-move play-move--up">
          <span aria-hidden>▲</span> {t(lang, 'placesUp', { n: movement.places })}
        </span>
      )
    case 'down':
      return (
        <span className="play-move play-move--down">
          <span aria-hidden>▼</span> {t(lang, 'placesDown', { n: movement.places })}
        </span>
      )
    case 'same':
      return <span className="play-move play-move--same">{t(lang, 'placesSame')}</span>
    default: {
      const _exhaustive: never = movement
      return _exhaustive
    }
  }
}

function RankRow({ row, isMe, lang }: { row: LeaderRow; isMe: boolean; lang: Lang }) {
  return (
    <li className={`play-rank${isMe ? ' play-rank--me' : ''}`}>
      <span className="play-rank__n">{row.rank}</span>
      <span className="play-rank__name">
        {row.name}
        {isMe && <span className="play-rank__you">{t(lang, 'you')}</span>}
      </span>
      <span className="play-rank__score">{row.score.toLocaleString()}</span>
    </li>
  )
}

const PRIZE_PLACE_KEY = {
  1: 'prizePlace1',
  2: 'prizePlace2',
  3: 'prizePlace3',
  4: 'prizePlace4',
  5: 'prizePlace5',
} as const satisfies Record<PrizeRank, StringKey>

function Podium({ me, top, revealed, lang }: { me: Me; top: LeaderRow[]; revealed: number; lang: Lang }) {
  const places = podiumPlaces(top, revealed)
  const won = myPrize(places, me.id)
  return (
    <main className="play__body">
      <section className="play-card">
        {won !== null && <PrizeBanner rank={won} lang={lang} />}
        <h1 className="play-title">{t(lang, 'podiumTitle')}</h1>
        <ol className="play-podium">
          {places.map((place) => (
            <PodiumRow key={place.rank} place={place} me={me} lang={lang} />
          ))}
        </ol>
        {showMyFinalRank(me.rank, revealed) && me.rank !== null && won === null && (
          <div className="play-standing">
            <span className="play-standing__rank">{t(lang, 'finalRank', { rank: me.rank })}</span>
            <span className="play-standing__score">{t(lang, 'points', { points: me.score.toLocaleString() })}</span>
          </div>
        )}
        <p className="play-lead">{podiumDone(revealed) ? t(lang, 'thanks') : t(lang, 'watchScreen')}</p>
      </section>
    </main>
  )
}

/** Shown from the moment the guest's own place is revealed on the big screen. */
function PrizeBanner({ rank, lang }: { rank: PrizeRank; lang: Lang }) {
  return (
    <div className={`play-win play-win--${rank}`} role="status">
      <span className="play-win__stars" aria-hidden>
        ★ ★ ★
      </span>
      <span className="play-win__place">{t(lang, PRIZE_PLACE_KEY[rank])}</span>
      <span className="play-win__line">{t(lang, rank === 1 ? 'wonChampion' : 'wonPrize')}</span>
    </div>
  )
}

function PodiumRow({ place, me, lang }: { place: PodiumPlace; me: Me; lang: Lang }) {
  const base = `play-podium__place play-podium__place--${place.rank}`
  switch (place.kind) {
    case 'coming':
    case 'empty':
      return (
        <li className={`${base} play-podium__place--hidden`}>
          <span className="play-podium__medal">{place.rank}</span>
          <span className="play-podium__name">{place.kind === 'coming' ? t(lang, 'placeHidden') : '—'}</span>
        </li>
      )
    case 'won': {
      const mine = place.row.playerId === me.id
      return (
        <li className={`${base}${mine ? ' play-podium__place--me' : ''}`}>
          <span className="play-podium__medal">{place.rank}</span>
          <span className="play-podium__name">
            <span className="play-podium__who">{place.row.name}</span>
            {mine && <span className="play-rank__you">{t(lang, 'you')}</span>}
          </span>
          <span className="play-podium__score">{place.row.score.toLocaleString()}</span>
        </li>
      )
    }
    default: {
      const _exhaustive: never = place
      return _exhaustive
    }
  }
}

export function Kicked({ lang }: { lang: Lang }) {
  return (
    <main className="play__body">
      <section className="play-card play-card--center">
        <h1 className="play-title">{t(lang, 'kickedTitle')}</h1>
        <p className="play-lead">{t(lang, 'kickedBody')}</p>
      </section>
    </main>
  )
}
