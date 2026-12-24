import { useQuizLanguages } from '../../../lang'
import { useId } from 'react'
import { languageTag, languageNames, type Lang, type I18nText } from '../../../../../shared/quiz'
import { DOUBLE_POINTS, NORMAL_POINTS, type QuizProblem, type RoundDraft } from './draft'
import { q } from './strings'
import './round-form.css'

// Form pieces shared by the map and choice round forms.

/** The first problem for each field path in this round, e.g. `prompt.zh` → "The 中文 question is missing." */
export function problemsByField(problems: QuizProblem[]): Map<string, string> {
  const byField = new Map<string, string>()
  for (const p of problems) if (!byField.has(p.field)) byField.set(p.field, p.message)
  return byField
}

export function FieldError({ text }: { text: string | undefined }) {
  return text ? <span className="qe-error">{text}</span> : null
}

/** Translations are entered by hand. */
export function TranslationFields({
  label,
  value,
  onChange,
  errors,
  path,
  disabled,
  long = false,
}: {
  label: string
  value: I18nText
  onChange: (value: I18nText) => void
  errors: Map<string, string>
  path: string
  disabled: boolean
  long?: boolean
}) {
  const languages = useQuizLanguages()
  const id = useId()
  const input = (lang: Lang, placeholder: string) => {
    const error = errors.get(`${path}.${lang}`)
    const props = {
      id: `${id}-${lang}`,
      className: `admin-input qe-input${error ? ' is-invalid' : ''}`,
      value: value[lang] ?? '',
      placeholder,
      disabled,
      lang: languageTag(lang),
      'aria-invalid': error ? true : undefined,
      onChange: (e: { target: { value: string } }) => onChange({ ...value, [lang]: e.target.value }),
    }
    return (
      <div className="qe-lang" key={lang}>
        <label className="qe-lang__tag" htmlFor={props.id}>
          {languageNames[lang]}
        </label>
        {long ? <textarea rows={2} {...props} /> : <input type="text" {...props} />}
        <FieldError text={error} />
      </div>
    )
  }
  return (
    <fieldset className="qe-field">
      <legend className="qe-field__label">{label}</legend>
      <div className="qe-bilingual">{languages.map((lang) => input(lang, languageNames[lang]))}</div>
    </fieldset>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  error,
  disabled,
  step = 1,
  suffix,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  error: string | undefined
  disabled: boolean
  step?: number
  suffix?: string
}) {
  const id = useId()
  return (
    <div className="qe-number">
      <label htmlFor={id} className="qe-field__label">
        {label}
      </label>
      <div className="qe-number__row">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          step={step}
          className={`admin-input qe-input${error ? ' is-invalid' : ''}`}
          value={Number.isFinite(value) ? value : ''}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
        />
        {suffix && <span className="admin-muted">{suffix}</span>}
      </div>
      <FieldError text={error} />
    </div>
  )
}

/** Time limit, double points and practice: the same for both kinds of round. */
export function TimeAndPoints<R extends RoundDraft>({
  round,
  onChange,
  errors,
  disabled,
}: {
  round: R
  onChange: (round: R) => void
  errors: Map<string, string>
  disabled: boolean
}) {
  return (
    <div className="qe-time">
      <NumberField
        label={q.timeLimit}
        value={round.timeLimitSec}
        suffix={q.secondsUnit}
        error={errors.get('timeLimitSec')}
        disabled={disabled}
        onChange={(timeLimitSec) => onChange({ ...round, timeLimitSec })}
      />
      <label className="qe-toggle">
        <input
          type="checkbox"
          checked={round.maxPoints === DOUBLE_POINTS}
          disabled={disabled}
          onChange={(e) => onChange({ ...round, maxPoints: e.target.checked ? DOUBLE_POINTS : NORMAL_POINTS })}
        />
        <span>
          <strong>{q.double}</strong>
          <small>{q.doubleHint}</small>
        </span>
      </label>
      <label className="qe-toggle">
        <input
          type="checkbox"
          checked={round.practice === true}
          disabled={disabled}
          aria-invalid={errors.has('practice') ? true : undefined}
          onChange={(e) => onChange({ ...round, practice: e.target.checked })}
        />
        <span>
          <strong>{q.practice}</strong>
          <small>{q.practiceHint}</small>
        </span>
      </label>
      <FieldError text={errors.get('practice')} />
    </div>
  )
}
