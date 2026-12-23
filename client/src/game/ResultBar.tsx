import { formatKm, pick, t } from '../../../shared/i18n'
import type { I18nText, Lang } from '../../../shared/quiz'
import type { RoundResult } from '../../../shared/scoring'
import { resultTone, revealSummary, type RevealSummary } from './round'

interface Props {
  /** null when this phone joined after the question started or sent nothing the server kept. */
  result: RoundResult | null
  /** Map rounds name the answer place. */
  answerLabel: I18nText | null
  /** Warm-up round: the points are shown so guests learn the scoring, but they are not added. */
  practice: boolean
  lang: Lang
}

function headline(summary: RevealSummary, lang: Lang): string {
  switch (summary.kind) {
    case 'skipped':
      return t(lang, 'youDidNotAnswer')
    case 'distance':
      return t(lang, 'kmAway', { km: formatKm(summary.km) })
    case 'right':
      return t(lang, 'correct')
    case 'wrong':
      return t(lang, 'wrong')
    default: {
      const _exhaustive: never = summary
      return _exhaustive
    }
  }
}

export function ResultBar({ result, answerLabel, practice, lang }: Props) {
  const points = result?.points ?? 0
  const summary = revealSummary(result)
  const tone = resultTone(summary)
  return (
    <div className={`result result--${tone}`} role="status">
      <p className="result__headline">{headline(summary, lang)}</p>
      <p className="result__detail">
        {answerLabel ? t(lang, 'answerWas', { label: pick(lang, answerLabel) }) : t(lang, 'watchScreen')}
      </p>
      <div className="result__score">
        <p className={`result__points result__points--${tone}`}>
          {points > 0 ? '+' : ''}
          {t(lang, 'points', { points })}
        </p>
        {practice && <p className="result__practice">{t(lang, 'practiceNoCount')}</p>}
      </div>
    </div>
  )
}
