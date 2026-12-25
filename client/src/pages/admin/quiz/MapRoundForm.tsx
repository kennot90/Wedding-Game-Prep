import { useEffect, useMemo, useRef, useState } from 'react'
import type { AdminToken } from '../../../../../shared/protocol'
import { SearchBox } from '../../../game/SearchBox'
import { usePinMap } from '../../../game/usePinMap'
import { useQuizLanguages } from '../../../lang'
import { useMapProvider } from '../../../maps/useMapProvider'
import { CluePhotoField, type UploadedPhoto } from './CluePhotoField'
import {
  CLOSENESS,
  applyCloseness,
  matchingCloseness,
  placeAnswer,
  setZoom,
  type MapRoundDraft,
  type QuizProblem,
} from './draft'
import { TranslationFields, FieldError, NumberField, TimeAndPoints, problemsByField } from './fields'
import { fmt, q } from './strings'

const PIN_ZOOM = 14
/** Where the editor map opens before a round has a pin. */
const WORLD = { center: { lat: 25, lng: 60 }, zoom: 2 }

type Note = { tone: 'ok' | 'error' | 'info'; text: string }

interface Props {
  round: MapRoundDraft
  onChange: (round: MapRoundDraft) => void
  problems: QuizProblem[]
  token: AdminToken
  disabled: boolean
}

const where = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`

export function MapRoundForm({ round, onChange, problems, token, disabled }: Props) {
  const errors = problemsByField(problems)
  // An upload finishes after the host may have typed more, so it must build on the newest round.
  const latest = useRef(round)
  latest.current = round
  const [note, setNote] = useState<Note | null>(null)

  const [lang] = useQuizLanguages()
  const provider = useMapProvider(lang)
  const { ref, state } = usePinMap({
    provider,
    lang,
    center: round.answer ?? WORLD.center,
    zoom: round.answer ? PIN_ZOOM : WORLD.zoom,
    onPick: (answer) => {
      if (disabled) return
      onChange(placeAnswer(latest.current, answer))
      setNote(null)
    },
  })
  const view = state.status === 'ready' ? state.view : null
  useEffect(() => view?.setGuess(round.answer), [view, round.answer?.lat, round.answer?.lng])
  useEffect(() => view?.setEditable(!disabled), [view, disabled])
  const near = useMemo(() => round.view.center, [round.view.center.lat, round.view.center.lng])

  const onUploaded = (photo: UploadedPhoto) => {
    const withPhoto: MapRoundDraft = { ...latest.current, media: { type: 'image', src: photo.src } }
    if (photo.gps) {
      onChange(placeAnswer(withPhoto, photo.gps))
      view?.focus(photo.gps, PIN_ZOOM)
      setNote({ tone: 'ok', text: fmt(q.gpsFound, { where: where(photo.gps) }) })
    } else {
      onChange(withPhoto)
      setNote({ tone: 'info', text: q.gpsMissing })
    }
  }

  const removePhoto = () => {
    const { media: _removed, ...rest } = latest.current
    onChange(rest)
    setNote(null)
  }

  const preset = matchingCloseness(round)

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
        hint={q.photoHint}
        onUploaded={onUploaded}
        onRemove={removePhoto}
      />

      <fieldset className="qe-field">
        <legend className="qe-field__label">{q.answerPin}</legend>
        <p className="admin-small admin-muted">{q.answerPinHint}</p>
        <div className="map-area qe-map">
          <div ref={ref} className="map" />
          {state.status === 'error' && <div className="map__error">{q.mapUnavailable}</div>}
          {!disabled && provider && (
            <SearchBox
              provider={provider}
              lang={lang}
              near={near}
              onLocate={(answer) => {
                onChange(placeAnswer(latest.current, answer))
                view?.focus(answer, PIN_ZOOM)
                setNote(null)
              }}
            />
          )}
        </div>
        {note && <p className={`admin-alert admin-alert--${note.tone}`}>{note.text}</p>}
        <p className="qe-pin">{round.answer ? fmt(q.pinAt, { where: where(round.answer) }) : q.noPin}</p>
        <FieldError text={errors.get('answer')} />
      </fieldset>

      <TranslationFields
        label={q.answerLabel}
        value={round.answerLabel}
        path="answerLabel"
        errors={errors}
        disabled={disabled}
        onChange={(answerLabel) => onChange({ ...round, answerLabel })}
      />

      <fieldset className="qe-field">
        <legend className="qe-field__label">{q.closeness}</legend>
        <div className="qe-presets" role="group" aria-label={q.closeness}>
          {CLOSENESS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="qe-preset"
              aria-pressed={preset?.id === p.id}
              disabled={disabled}
              onClick={() => onChange(applyCloseness(round, p))}
            >
              <strong>{p.label}</strong>
              <small>{fmt(q.presetDetail, { full: p.fullRadiusKm })}</small>
            </button>
          ))}
        </div>
        <div className="qe-start">
          <span className="admin-small admin-muted">{preset ? q.startHint : q.customHint}</span>
          <button
            type="button"
            className="admin-btn admin-btn--quiet"
            disabled={!view}
            onClick={() => view?.focus(round.view.center, round.view.zoom)}
          >
            {q.previewStart}
          </button>
        </div>
        <details className="qe-advanced">
          <summary>{q.advanced}</summary>
          <div className="qe-advanced__grid">
            <NumberField
              label={q.fullRadius}
              value={round.fullRadiusKm}
              step={0.1}
              suffix="km"
              error={errors.get('fullRadiusKm')}
              disabled={disabled}
              onChange={(fullRadiusKm) => onChange({ ...round, fullRadiusKm })}
            />
            <NumberField
              label={q.falloff}
              value={round.falloffKm}
              suffix="km"
              error={errors.get('falloffKm')}
              disabled={disabled}
              onChange={(falloffKm) => onChange({ ...round, falloffKm })}
            />
            <NumberField
              label={q.startZoom}
              value={round.view.zoom}
              error={errors.get('view.zoom')}
              disabled={disabled}
              onChange={(zoom) => onChange(setZoom(round, zoom))}
            />
          </div>
          <p className="admin-small admin-muted">{q.advancedHint}</p>
        </details>
      </fieldset>

      <TimeAndPoints round={round} onChange={onChange} errors={errors} disabled={disabled} />
    </div>
  )
}
