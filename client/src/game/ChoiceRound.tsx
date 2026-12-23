import { useRef } from 'react'
import { pick, t } from '../../../shared/i18n'
import type { PublicChoiceQuestion } from '../../../shared/protocol'
import type { Lang } from '../../../shared/quiz'
import { useFitTiles } from './fitPrompt'
import { ResultBar } from './ResultBar'
import { revealedOption, type RevealedOption, type RoundPhase } from './round'
import { WaitingNote } from './WaitingNote'

export type ChoiceSolution = { correctIndex: number }

interface Props {
  question: PublicChoiceQuestion
  lang: Lang
  /** The phone's pick while answering, the server's record once locked or revealed. */
  choice: number | null
  phase: RoundPhase<ChoiceSolution>
  /** One tap locks the answer in: there is no Confirm on a choice round. */
  onPick: (choice: number) => void
}

const OPTION_LABELS = ['A', 'B', 'C', 'D']

const REVEALED_CLASS: Record<RevealedOption, string> = {
  'picked-right': 'correct mine',
  answer: 'correct',
  'picked-wrong': 'wrong mine',
  other: 'dimmed',
}

export function ChoiceRound({ question, lang, choice, phase, onPick }: Props) {
  const gridRef = useRef<HTMLDivElement>(null)
  useFitTiles(gridRef, `${question.id}:${lang}:${phase.kind}`)
  function revealed(i: number): RevealedOption | null {
    return phase.kind === 'revealed' ? revealedOption(i, phase.solution.correctIndex, choice) : null
  }

  return (
    <>
      <div ref={gridRef} className={`choices choices--${optionTextSize(question.options.map((o) => pick(lang, o)))}`}>
        {question.options.map((option, i) => {
          const shown = revealed(i)
          const state = shown ? REVEALED_CLASS[shown] : i === choice ? 'selected' : ''
          return (
            <button
              key={OPTION_LABELS[i]}
              type="button"
              className={`choice choice--${i} ${state}`}
              disabled={phase.kind !== 'answering'}
              onClick={() => onPick(i)}
            >
              <span className="choice__label">{OPTION_LABELS[i]}</span>
              {pick(lang, option)}
              {shown && <OptionTags shown={shown} lang={lang} />}
            </button>
          )
        })}
      </div>
      <footer className="action-bar">
        <ChoiceFooter question={question} phase={phase} lang={lang} />
      </footer>
    </>
  )
}

function OptionTags({ shown, lang }: { shown: RevealedOption; lang: Lang }) {
  const answer = shown === 'picked-right' || shown === 'answer'
  const mine = shown === 'picked-right' || shown === 'picked-wrong'
  if (!answer && !mine) return null
  return (
    <span className="choice__tags">
      {answer && <span className="choice__tag choice__tag--answer">{t(lang, 'answerTag')} ✓</span>}
      {mine && (
        <span className={`choice__tag choice__tag--${answer ? 'mine' : 'mine-wrong'}`}>
          {t(lang, 'yourPick')}
          {answer ? '' : ' ✕'}
        </span>
      )}
    </span>
  )
}

function ChoiceFooter({
  question,
  phase,
  lang,
}: {
  question: PublicChoiceQuestion
  phase: RoundPhase<ChoiceSolution>
  lang: Lang
}) {
  switch (phase.kind) {
    case 'answering':
      return <p className="action-bar__hint action-bar__hint--tap">{t(lang, 'tapToLock')}</p>
    case 'waiting':
      return <WaitingNote why={phase.why} lang={lang} />
    case 'revealed':
      return (
        <ResultBar
          result={phase.result}
          answerLabel={question.options[phase.solution.correctIndex] ?? null}
          practice={question.practice}
          lang={lang}
        />
      )
    default: {
      const _exhaustive: never = phase
      return _exhaustive
    }
  }
}

/** How wide a line of text runs, with a Chinese character counting as two letters. */
const textWidth = (text: string) => [...text].reduce((n, c) => n + (/\p{Script=Han}/u.test(c) ? 2 : 1), 0)

/** Long options get smaller type, the same for every tile of the question, so none is cut off. */
export function optionTextSize(options: readonly string[]): 'normal' | 'long' | 'longer' {
  const widest = Math.max(0, ...options.map(textWidth))
  return widest > 30 ? 'longer' : widest > 16 ? 'long' : 'normal'
}
