import { useEffect, useState, type FormEvent } from 'react'
import { SEAT_QUERY_MAX, seatQueryLongEnough, type PublicRoom, type SeatMatch } from '../../../../shared/seating'
import { useLang } from '../../lang'
import { searchSeat, type SeatSearch } from './api'
import { RoomPlan } from './RoomPlan'
import { st } from './strings'
import './seat.css'

type Phase = { kind: 'idle' } | { kind: 'searching' } | { kind: 'answer'; answer: SeatSearch }

const TYPING_PAUSE_MS = 400

/** `/seat`: a guest types their name and sees their table, seat and where the table is in the room. */
export function SeatPage() {
  const { lang, setLang } = useLang()
  const [query, setQuery] = useState('')
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [submitted, setSubmitted] = useState(0)
  const trimmed = query.trim()

  useEffect(() => {
    const previousTitle = document.title
    const previousLanguage = document.documentElement.lang
    document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : 'en'
    document.title = st(lang, 'pageTitle')
    return () => {
      document.title = previousTitle
      document.documentElement.lang = previousLanguage
    }
  }, [lang])

  // Results follow the typing after a short pause; the Find button skips the wait.
  useEffect(() => {
    if (!seatQueryLongEnough(trimmed)) return setPhase(submitted > 0 && trimmed ? tooShort : { kind: 'idle' })
    const controller = new AbortController()
    const timer = window.setTimeout(
      () => {
        setPhase({ kind: 'searching' })
        searchSeat(trimmed, controller.signal)
          .then((answer) => setPhase({ kind: 'answer', answer }))
          .catch(() => {})
      },
      submitted > 0 ? 0 : TYPING_PAUSE_MS,
    )
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [trimmed, submitted])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setSubmitted((n) => n + 1)
  }

  return (
    <div className="seat">
      <main className="seat__card">
        <div className="seat__top">
          <h1 className="seat__title">{st(lang, 'pageTitle')}</h1>
          <button
            type="button"
            className="seat__lang"
            aria-label={st(lang, 'switchLabel')}
            onClick={() => setLang(lang === 'en' ? 'zh' : 'en')}
          >
            {st(lang, 'switchTo')}
          </button>
        </div>
        <p className="seat__lead">{st(lang, 'lead')}</p>
        <form className="seat__form" onSubmit={submit} role="search">
          <label className="seat__sr" htmlFor="seat-name">
            {st(lang, 'nameLabel')}
          </label>
          <input
            id="seat-name"
            className="seat__input"
            value={query}
            maxLength={SEAT_QUERY_MAX}
            autoComplete="name"
            autoCapitalize="words"
            enterKeyHint="search"
            placeholder={st(lang, 'namePlaceholder')}
            onChange={(e) => {
              setQuery(e.target.value)
              setSubmitted(0)
            }}
          />
          <button type="submit" className="seat__find">
            {st(lang, 'find')}
          </button>
        </form>
        <div aria-live="polite">
          <Answer phase={phase} />
        </div>
      </main>
    </div>
  )
}

const tooShort: Phase = { kind: 'answer', answer: { kind: 'too-short' } }

function Answer({ phase }: { phase: Phase }) {
  const { lang } = useLang()
  switch (phase.kind) {
    case 'idle':
      return null
    case 'searching':
      return <p className="seat__note">{st(lang, 'searching')}</p>
    case 'answer':
      break
    default: {
      const _exhaustive: never = phase
      return _exhaustive
    }
  }
  const answer = phase.answer
  switch (answer.kind) {
    case 'found':
      return <Matches key={answer.matches.map((m) => m.name).join('|')} matches={answer.matches} room={answer.room} />
    case 'none':
    case 'too-many':
    case 'not-ready':
    case 'too-short':
    case 'rate-limited':
    case 'offline':
      return <p className="seat__note seat__note--warn">{st(lang, NOTE_KEYS[answer.kind])}</p>
    default: {
      const _exhaustive: never = answer
      return _exhaustive
    }
  }
}

const NOTE_KEYS = {
  none: 'none',
  'too-many': 'tooMany',
  'not-ready': 'notReady',
  'too-short': 'tooShort',
  'rate-limited': 'rateLimited',
  offline: 'offline',
} as const

/** One match shows its table straight away; several ask "is this you?" first. */
function Matches({ matches, room }: { matches: SeatMatch[]; room: PublicRoom }) {
  const { lang } = useLang()
  const [chosen, setChosen] = useState<number | null>(matches.length === 1 ? 0 : null)
  const pick = chosen === null ? null : matches[chosen]
  return (
    <div className="seat__answer">
      {matches.length > 1 && <h2 className="seat__subtitle">{st(lang, 'isThisYou')}</h2>}
      <ul className="seat__matches">
        {matches.map((m, i) => (
          <li key={i}>
            <button type="button" className="seat__match" aria-pressed={chosen === i} onClick={() => setChosen(i)}>
              <span className="seat__name">{m.name}</span>
              {m.table ? (
                <span className="seat__where">
                  <b>{m.table.name}</b>
                  {m.seat !== null && <span> · {st(lang, 'seat', { n: m.seat })}</span>}
                </span>
              ) : (
                <span className="seat__where seat__where--none">{st(lang, 'noTableYet')}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {pick?.table && (
        <section className="seat__room" aria-labelledby="seat-room-title">
          <h2 id="seat-room-title" className="seat__subtitle">
            {st(lang, 'roomTitle', { table: pick.table.name })}
          </h2>
          <RoomPlan room={room} highlight={pick.table.id} />
        </section>
      )}
    </div>
  )
}
