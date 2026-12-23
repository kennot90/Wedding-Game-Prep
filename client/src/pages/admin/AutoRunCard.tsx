import { useState, type KeyboardEvent } from 'react'
import type { AdminSnapshot, AutoSettings, Timer } from '../../../../shared/protocol'
import { remainingMs, useNow } from '../../live/socket'
import {
  SECONDS_FIELDS,
  autoStatus,
  formatRounds,
  parseRounds,
  parseSeconds,
  secondsChange,
  type Parsed,
} from './autoRun'
import type { SendCommand } from './live'
import { commandErrorText } from './actions'
import { s } from './strings'
import './autoRun.css'

type Note = { tone: 'ok' | 'error'; text: string } | null

/** "Auto-run: On | Off", the waits between steps, the photo-break rounds, and a live "Next step in 12 s". */
export function AutoRunCard({
  snapshot,
  offsetMs,
  send,
  disabled,
}: {
  snapshot: AdminSnapshot
  offsetMs: number
  send: SendCommand
  disabled: boolean
}) {
  const { auto, autoStep, stage } = snapshot
  const [note, setNote] = useState<Note>(null)
  const [sending, setSending] = useState(false)

  const save = async (changes: Partial<AutoSettings>) => {
    setSending(true)
    const res = await send({ type: 'set-auto', auto: changes })
    setSending(false)
    setNote(res.ok ? { tone: 'ok', text: s.autoSaved } : { tone: 'error', text: commandErrorText(res.error) })
  }

  return (
    <section className="admin-card admin-auto" aria-labelledby="admin-auto-title">
      <div className="admin-screen__row">
        <h2 id="admin-auto-title" className="admin-screen__title">
          {s.autoTitle}
        </h2>
        <div className="admin-screen__switch admin-auto__switch" role="group" aria-labelledby="admin-auto-title">
          {[true, false].map((on) => (
            <button
              key={String(on)}
              type="button"
              className="admin-screen__option"
              aria-pressed={auto.on === on}
              aria-label={on ? s.autoTurnOn : s.autoTurnOff}
              disabled={disabled || sending}
              onClick={() => auto.on !== on && void save({ on })}
            >
              {on ? s.autoOn : s.autoOff}
            </button>
          ))}
        </div>
      </div>
      <Status stage={stage} auto={auto} autoStep={autoStep} offsetMs={offsetMs} />

      <div className="admin-auto__fields">
        {SECONDS_FIELDS.map(({ key, label }) => (
          <Field
            key={key}
            id={`admin-auto-${key}`}
            label={label}
            unit={s.autoSecondsUnit}
            value={String(auto[key])}
            parse={(text) => parseSeconds(text, key)}
            disabled={disabled}
            onSave={(value: number) => save(secondsChange(key, value))}
            onInvalid={(text) => setNote({ tone: 'error', text })}
          />
        ))}
      </div>
      <Field
        id="admin-auto-breaks"
        label={s.autoBreaksLabel}
        value={formatRounds(auto.breakAfter)}
        parse={parseRounds}
        same={(a, b) => formatRounds(a) === formatRounds(b)}
        disabled={disabled}
        wide
        onSave={(breakAfter: number[]) => save({ breakAfter })}
        onInvalid={(text) => setNote({ tone: 'error', text })}
      />
      <p className="admin-hint">{s.autoBreaksHint}</p>
      {note && (
        <p
          className={`admin-auto__note admin-auto__note--${note.tone}`}
          role={note.tone === 'error' ? 'alert' : 'status'}
        >
          {note.text}
        </p>
      )}
    </section>
  )
}

/** Its own component so only this line re-renders while the countdown runs. */
function Status({
  stage,
  auto,
  autoStep,
  offsetMs,
}: {
  stage: AdminSnapshot['stage']
  auto: AutoSettings
  autoStep: Timer | null
  offsetMs: number
}) {
  const now = useNow(autoStep?.kind === 'running', 250)
  const left = autoStep ? remainingMs(autoStep, offsetMs, now) : 0
  const live = autoStep?.kind === 'running'
  return (
    <p className={`admin-auto__status${live ? ' is-live' : ''}`} role="status" aria-live="off">
      {live && <span className="admin-auto__dot" aria-hidden="true" />}
      {autoStatus(stage, auto, autoStep, left)}
    </p>
  )
}

/**
 * A text box that saves on blur or Enter. While the host is typing, a snapshot never overwrites the text;
 * a value that does not parse goes back to the saved one.
 */
function Field<T>({
  id,
  label,
  unit,
  value,
  parse,
  same = (a, b) => a === b,
  disabled,
  wide = false,
  onSave,
  onInvalid,
}: {
  id: string
  label: string
  unit?: string
  /** The saved value, as text. */
  value: string
  parse: (text: string) => Parsed<T>
  same?: (a: T, b: T) => boolean
  disabled: boolean
  wide?: boolean
  onSave: (value: T) => void
  onInvalid: (error: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    setDraft(null)
    const parsed = parse(draft)
    if (!parsed.ok) {
      onInvalid(parsed.error)
      return
    }
    const saved = parse(value)
    if (saved.ok && same(saved.value, parsed.value)) return
    onSave(parsed.value)
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') e.currentTarget.blur()
    if (e.key === 'Escape') {
      setDraft(null)
      e.currentTarget.blur()
    }
  }
  return (
    <div className={`admin-auto__field${wide ? ' admin-auto__field--wide' : ''}`}>
      <label htmlFor={id} className="admin-auto__label">
        {label}
      </label>
      <div className="admin-auto__box">
        <input
          id={id}
          className="admin-input admin-auto__input"
          inputMode="numeric"
          enterKeyHint="done"
          autoComplete="off"
          value={draft ?? value}
          disabled={disabled}
          onFocus={() => setDraft(value)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={onKey}
        />
        {unit && <span className="admin-auto__unit">{unit}</span>}
      </div>
    </div>
  )
}
