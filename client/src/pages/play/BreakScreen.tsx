import { t } from '../../../../shared/i18n'
import { roundNumber, type Me, type RoundCounts } from '../../../../shared/protocol'
import type { Lang } from '../../../../shared/quiz'

/** A photo break between rounds: nothing to tap, so a calm card pointing at the big screen, with where you stand. */
export function BreakScreen({ me, index, rounds, lang }: { me: Me; index: number; rounds: RoundCounts; lang: Lang }) {
  const round = roundNumber(index, rounds)
  return (
    <main className="play__body">
      <section className="play-card play-card--center play-break">
        <div className="play-rings" aria-hidden />
        <p className="play-eyebrow">{t(lang, 'afterRound', { n: round.n, total: round.of })}</p>
        <h1 className="play-title">{t(lang, 'breakTitle')}</h1>
        <p className="play-break__watch">{t(lang, 'watchScreen')}</p>
        <p className="play-lead">{t(lang, 'breakBody')}</p>
        <div className="play-standing play-break__standing">
          <span className="play-standing__rank">
            {me.rank === null ? t(lang, 'notRankedYet') : t(lang, 'yourRank', { rank: me.rank })}
          </span>
          <span className="play-standing__score">{t(lang, 'points', { points: me.score.toLocaleString() })}</span>
        </div>
      </section>
    </main>
  )
}
