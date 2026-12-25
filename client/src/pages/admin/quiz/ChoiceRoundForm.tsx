import { useId, useRef } from 'react'
import { MAX_OPTIONS, MIN_OPTIONS } from '../../../../../shared/quiz'
import type { AdminToken } from '../../../../../shared/protocol'
import { CluePhotoField } from './CluePhotoField'
import { removeOption, type ChoiceRoundDraft, type QuizProblem } from './draft'
import { TranslationFields, FieldError, TimeAndPoints, problemsByField } from './fields'
import { fmt, q } from './strings'

interface Props {
  round: ChoiceRoundDraft
  onChange: (round: ChoiceRoundDraft) => void
  problems: QuizProblem[]
  token: AdminToken
  disabled: boolean
}

export function ChoiceRoundForm({ round, onChange, problems, token, disabled }: Props) {
  const errors = problemsByField(problems)
  const group = useId()
  // An upload finishes after the host may have typed more, so it must build on the newest round.
  const latest = useRef(round)
  latest.current = round
  return (
    <div className="qe-fields">
      <TranslationFields
        label={q.prompt}
        value={round.prompt}
        path="prompt"
        long
        errors={errors}
        disabled={disabled}
        onChange={(prompt) => onChange({ ...round, prompt })}
      />

      <CluePhotoField
        media={round.media}
        token={token}
        disabled={disabled}
        hint={q.photoHintChoice}
        onUploaded={(photo) => onChange({ ...latest.current, media: { type: 'image', src: photo.src } })}
        onRemove={() => {
          const { media: _removed, ...rest } = latest.current
          onChange(rest)
        }}
      />

      <fieldset className="qe-field">
        <legend className="qe-field__label">{q.options}</legend>
        <p className="admin-small admin-muted">{q.optionsHint}</p>
        <ol className="qe-options">
          {round.options.map((option, i) => (
            <li key={i} className={`qe-option${round.correctIndex === i ? ' is-correct' : ''}`}>
              <div className="qe-option__head">
                <label className="qe-option__correct">
                  <input
                    type="radio"
                    name={group}
                    checked={round.correctIndex === i}
                    disabled={disabled}
                    onChange={() => onChange({ ...round, correctIndex: i })}
                  />
                  {round.correctIndex === i ? q.correct : q.markCorrect}
                </label>
                {round.options.length > MIN_OPTIONS && (
                  <button
                    type="button"
                    className="admin-btn admin-btn--quiet"
                    disabled={disabled}
                    onClick={() => onChange(removeOption(round, i))}
                  >
                    {q.removeOption}
                  </button>
                )}
              </div>
              <TranslationFields
                label={fmt(q.optionN, { n: i + 1 })}
                value={option}
                path={`options.${i}`}
                errors={errors}
                disabled={disabled}
                onChange={(next) => onChange({ ...round, options: round.options.map((o, j) => (j === i ? next : o)) })}
              />
            </li>
          ))}
        </ol>
        <FieldError text={errors.get('options') ?? errors.get('correctIndex')} />
        {round.options.length < MAX_OPTIONS && (
          <button
            type="button"
            className="admin-btn admin-btn--outline admin-btn--small"
            disabled={disabled}
            onClick={() => onChange({ ...round, options: [...round.options, {}] })}
          >
            {q.addOption}
          </button>
        )}
      </fieldset>

      <TimeAndPoints round={round} onChange={onChange} errors={errors} disabled={disabled} />
    </div>
  )
}
