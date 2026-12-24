import { useQuizLanguages } from '../../lang'
import { pick } from '../../../../shared/i18n'
import { languageTag } from '../../../../shared/quiz'
import type { ReactNode } from 'react'
import { roundNumber, type AdminSnapshot, type RoundCounts } from '../../../../shared/protocol'
import type { I18nText, Question } from '../../../../shared/quiz'
import { questionMark, roundText, type QuestionMark, type Stage } from './actions'
import { fmt, s } from './strings'
import './question.css'

type Upcoming = AdminSnapshot['upcoming']

const KIND: Record<Question['kind'], string> = { map: s.kindMap, choice: s.kindChoice }
const KIND_SHORT: Record<Question['kind'], string> = { map: s.kindMapShort, choice: s.kindChoiceShort }
const MARK: Record<QuestionMark, string | null> = { done: s.doneBadge, now: s.nowShowing, next: s.upNext, later: null }

/** The host's view of the run: what is on screen now (with the answer once revealed) and what comes next. */
/** "P1" for a practice round, "3" for the third scored one, so the list matches the big screen's numbering. */
function shortNumber(index: number, rounds: RoundCounts): string {
  const round = roundNumber(index, rounds)
  return fmt(round.practice ? s.practiceShort : s.roundShort, { n: round.n })
}

export function QuestionPanel({ stage, upcoming, rounds }: { stage: Stage; upcoming: Upcoming; rounds: RoundCounts }) {
  const [first] = useQuizLanguages()
  const next = upcoming.find((q) => questionMark(q.index, stage) === 'next')
  return (
    <section className="admin-card" aria-labelledby="admin-question">
      <h2 id="admin-question" className="admin-card__title">
        {s.questionTitle}
      </h2>
      <Current stage={stage} next={next} rounds={rounds} />
      {upcoming.length > 0 && (
        <>
          <h3 className="admin-label admin-runorder__title">{s.runOrder}</h3>
          <ol className="admin-runorder">
            {upcoming.map((q) => {
              const mark = questionMark(q.index, stage)
              const badge = MARK[mark]
              const practice = roundNumber(q.index, rounds).practice
              return (
                <li key={q.index} className={`admin-runorder__item is-${mark}${practice ? ' is-practice' : ''}`}>
                  <span className="admin-runorder__n">{shortNumber(q.index, rounds)}</span>
                  <span className="admin-runorder__prompt">
                    {practice && <span className="admin-badge admin-badge--practice">{s.practiceBadge}</span>}{' '}
                    {pick(first, q.prompt)}
                  </span>
                  <span className="admin-runorder__kind">{KIND_SHORT[q.kind]}</span>
                  {badge && <span className={`admin-badge admin-badge--${mark}`}>{badge}</span>}
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}

function Current({ stage, next, rounds }: { stage: Stage; next: Upcoming[number] | undefined; rounds: RoundCounts }) {
  const [first] = useQuizLanguages()
  switch (stage.name) {
    case 'question':
      return (
        <Preview
          badge={s.nowShowing}
          round={roundText(stage.index, rounds)}
          prompt={stage.question.prompt}
          kind={stage.question.kind}
        >
          <span>{fmt(s.seconds, { n: stage.question.timeLimitSec })}</span>
          <span>{fmt(s.pointsMax, { n: stage.question.maxPoints })}</span>
        </Preview>
      )
    case 'reveal':
      return (
        <Preview
          badge={s.nowShowing}
          round={roundText(stage.index, rounds)}
          prompt={stage.question.prompt}
          kind={stage.question.kind}
        >
          <span className="admin-preview__answer">
            {fmt(s.answerIs, { label: pick(first, answerText(stage.question)) })}
          </span>
        </Preview>
      )
    case 'lobby':
    case 'leaderboard':
    case 'break':
      return next ? (
        <Preview badge={s.upNext} round={roundText(next.index, rounds)} prompt={next.prompt} kind={next.kind} />
      ) : (
        <p className="admin-muted">{stage.name === 'lobby' ? s.noQuestionYet : s.allQuestionsDone}</p>
      )
    case 'podium':
      return <p className="admin-muted">{s.allQuestionsDone}</p>
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

function answerText(q: Question): I18nText {
  switch (q.kind) {
    case 'map':
      return q.answerLabel
    case 'choice':
      return q.options[q.correctIndex] ?? { en: '?', zh: '?' }
    default: {
      const _exhaustive: never = q
      return _exhaustive
    }
  }
}

function Preview({
  badge,
  round,
  prompt,
  kind,
  children,
}: {
  badge: string
  round: string
  prompt: I18nText
  kind: Question['kind']
  children?: ReactNode
}) {
  const [first, second] = useQuizLanguages()
  return (
    <div className="admin-preview">
      <div className="admin-preview__meta">
        <span className="admin-badge admin-badge--now">{badge}</span>
        <span>{round}</span>
        <span>·</span>
        <span>{KIND[kind]}</span>
      </div>
      <p className="admin-preview__prompt" lang={languageTag(first)}>
        {pick(first, prompt)}
      </p>
      <p className="admin-preview__zh" lang={languageTag(second)}>
        {pick(second, prompt)}
      </p>
      {children && <div className="admin-preview__facts">{children}</div>}
    </div>
  )
}
