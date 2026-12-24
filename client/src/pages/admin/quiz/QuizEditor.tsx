import { pick } from '../../../../../shared/i18n'
import { QuizLanguages } from '../../../lang'
import { TranslationFields, problemsByField } from './fields'
import { LangSchema, languageNames, defaultLanguages, type Lang } from '../../../../../shared/quiz'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AdminToken } from '../../../../../shared/protocol'
import type { Confirm } from '../actions'
import { ConfirmDialog } from '../ConfirmDialog'
import { loadQuiz, saveQuiz } from './api'
import { ChoiceRoundForm } from './ChoiceRoundForm'
import {
  checkDraft,
  copyRound,
  hasTypeSpecificWork,
  moveRound,
  switchKind,
  newChoiceRound,
  newMapRound,
  type QuizDraft,
  type QuizProblem,
  type RoundDraft,
} from './draft'
import { ImportQuiz } from './ImportQuiz'
import { MapRoundForm } from './MapRoundForm'
import { RoundRow } from './RoundRow'
import { fmt, q } from './strings'
import '../controls.css'
import './quiz-editor.css'

type Notice = { tone: 'ok' | 'error' | 'info'; text: string }

/** The host builds and edits the quiz here. Nothing reaches the server until "Save quiz". */
export function QuizEditor({ token, editable }: { token: AdminToken; editable: boolean }) {
  const [saved, setSaved] = useState<QuizDraft | null>(null)
  // The saved quiz's version when this page loaded it, so a save can tell if another device saved since.
  const [version, setVersion] = useState<string | null>(null)
  const [conflict, setConflict] = useState(false)
  const [draft, setDraft] = useState<QuizDraft | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [showProblems, setShowProblems] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<RoundDraft | null>(null)
  const [switching, setSwitching] = useState<{ round: RoundDraft; kind: RoundDraft['kind'] } | null>(null)
  const [restored, setRestored] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const listScrollTop = useRef(0)
  // Bumped by a tap on a problem, so the jump also happens when that round is already open.
  const [problemJump, setProblemJump] = useState(0)

  // The admin view scrolls inside its own panel. Opening a round starts at its top, a tapped problem
  // brings its field into view, and going back returns the list to where it was.
  useLayoutEffect(() => {
    const scroller = root.current?.closest<HTMLElement>('.admin')
    if (!scroller) return
    if (openId === null) {
      scroller.scrollTop = listScrollTop.current
      return
    }
    const field = problemJump > 0 ? root.current?.querySelector<HTMLElement>('[aria-invalid="true"], .qe-error') : null
    if (field) {
      field.scrollIntoView({ block: 'center' })
      field.focus({ preventScroll: true })
    } else {
      scroller.scrollTop = 0
    }
  }, [openId, problemJump])

  useEffect(() => {
    let live = true
    void loadQuiz(token).then((loaded) => {
      if (!live) return
      if (!loaded.ok) return setLoadError(loaded.text)
      setSaved(loaded.quiz)
      setVersion(loaded.version)
      const stored = takeStoredDraft(loaded.quiz)
      switch (stored.kind) {
        case 'restored':
          setDraft(stored.draft)
          setRestored(true)
          break
        case 'stale':
          setDraft(loaded.quiz)
          setNotice({ tone: 'info', text: q.staleDraftDropped })
          break
        case 'none':
          setDraft(loaded.quiz)
          break
        default: {
          const exhaustive: never = stored
          return exhaustive
        }
      }
    })
    return () => {
      live = false
    }
  }, [token])

  const dirty = draft !== null && !sameQuiz(draft, saved)
  useEffect(() => {
    if (draft && saved) storeDraft(dirty ? { basedOn: saved, draft } : null)
  }, [draft, saved, dirty])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (loadError) return <p className="admin-alert admin-alert--error">{loadError}</p>
  if (!draft) return <p className="admin-muted">{q.loading}</p>

  const languages = draft.languages ?? defaultLanguages
  const changeLanguages = (next: Lang[]) => {
    setDraft({ ...draft, languages: next })
    setNotice(null)
  }
  const rounds = draft.questions
  const openRoundById = (id: string | null, toProblem = false) => {
    if (openId === null) listScrollTop.current = root.current?.closest('.admin')?.scrollTop ?? 0
    setOpenId(id)
    setProblemJump((n) => (toProblem ? n + 1 : 0))
  }
  // Built from the newest draft, because a photo upload finishes after the host may have edited more.
  const changeRounds = (change: (rounds: RoundDraft[]) => RoundDraft[]) => {
    setDraft((current) => current && { ...current, questions: change(current.questions) })
    setNotice(null)
  }
  const updateRound = (round: RoundDraft) => changeRounds((rs) => rs.map((r) => (r.id === round.id ? round : r)))
  const copyAt = (index: number) => {
    changeRounds((rs) => copyRound(rs, index).rounds)
    setNotice({ tone: 'info', text: fmt(q.copyOf, { n: index + 1, copy: index + 2 }) })
  }
  const changeKind = (round: RoundDraft, kind: RoundDraft['kind']) => {
    if (round.kind === kind) return
    if (hasTypeSpecificWork(round)) return setSwitching({ round, kind })
    updateRound(switchKind(round, kind))
  }
  const addRound = (round: RoundDraft) => {
    changeRounds((rs) => [...rs, round])
    openRoundById(round.id)
  }
  // Shown from the first save attempt on, and re-checked every render so a fixed field clears as the host types.
  const checked = checkDraft(draft)
  const live: QuizProblem[] = showProblems && !checked.ok ? checked.problems : []

  /** `replace` saves over whatever is on the server, after the host confirms a clash with another device. */
  const save = async (replace = false) => {
    if (!checked.ok) {
      setShowProblems(true)
      setNotice(null)
      return
    }
    setConflict(false)
    setSaving(true)
    const result = await saveQuiz(token, checked.quiz, replace ? null : version)
    setSaving(false)
    if (!result.ok) {
      if (result.changedElsewhere) return setConflict(true)
      setNotice({ tone: 'error', text: [result.text, ...result.problems.map((p) => p.text)].join(' ') })
      return
    }
    setVersion(result.version)
    setSaved(result.quiz)
    setDraft(result.quiz)
    setRestored(false)
    setShowProblems(false)
    setNotice({ tone: 'ok', text: q.savedNote })
  }

  const discard = () => {
    setDraft(saved)
    setRestored(false)
    setShowProblems(false)
    setNotice(null)
    setDiscarding(false)
  }

  const open = rounds.findIndex((r) => r.id === openId)
  const openRound = rounds[open]
  const roundProblems = (index: number) => live.filter((p) => p.round === index)
  const disabled = !editable || saving

  return (
    <div className="qe" ref={root}>
      <QuizLanguages.Provider value={languages}>
        {!openRound && (
          <fieldset className="qe-languages" disabled={disabled}>
            <legend>Quiz languages</legend>
            <div className="qe-bilingual">
              {[0, 1].map((i) => (
                <label className="qe-field__label" key={i}>
                  {i === 0 ? 'First language' : 'Second language'}
                  <select
                    className="admin-input"
                    value={languages[i]}
                    onChange={(e) => {
                      const lang = LangSchema.parse(e.currentTarget.value)
                      const next = [...languages]
                      const previous = next.indexOf(lang)
                      if (previous >= 2) next.splice(previous, 1)
                      else if (previous >= 0) next[previous] = languages[i]
                      next[i] = lang
                      changeLanguages(next)
                    }}
                  >
                    {LangSchema.options.map((lang) => (
                      <option value={lang} key={lang}>
                        {languageNames[lang]} ({lang.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <p className="admin-muted">
              The big screen shows both languages in this order. Guests choose one on their phone.
            </p>
            <div className="qe-extra">
              Also offer on phones
              {LangSchema.options
                .filter((lang) => !languages.slice(0, 2).includes(lang))
                .map((lang) => (
                  <label key={lang}>
                    <input
                      type="checkbox"
                      checked={languages.includes(lang)}
                      onChange={(e) =>
                        changeLanguages(
                          e.currentTarget.checked ? [...languages, lang] : languages.filter((l) => l !== lang),
                        )
                      }
                    />
                    {languageNames[lang]}
                  </label>
                ))}
            </div>
            <p className="admin-muted">
              Write the title, questions and answers in every selected language. Clear any extra languages you don’t
              need, then choose Save quiz.
            </p>
            <TranslationFields
              label="Quiz title"
              value={draft.title}
              onChange={(title) => {
                setDraft({ ...draft, title })
                setNotice(null)
              }}
              errors={problemsByField(live.filter((p) => p.round === null))}
              path="title"
              disabled={disabled}
            />
          </fieldset>
        )}
        {!editable && <p className="admin-alert admin-alert--info">{q.readOnly}</p>}
        {restored && (
          <p className="admin-alert admin-alert--info">
            {q.restoredDraft}{' '}
            <button
              type="button"
              className="admin-btn admin-btn--quiet admin-btn--small"
              onClick={() => setDiscarding(true)}
            >
              {q.discard}
            </button>
          </p>
        )}

        {openRound ? (
          <section className="qe-form" aria-label={fmt(q.editingRound, { n: open + 1 })}>
            <div className="qe-form__head">
              <button
                type="button"
                className="admin-btn admin-btn--outline admin-btn--small"
                onClick={() => openRoundById(null)}
              >
                {q.backToRounds}
              </button>
              <h3>{fmt(q.editingRound, { n: open + 1 })}</h3>
              <div className="qe-kind-switch" role="group" aria-label={q.roundType}>
                {(['map', 'choice'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={`admin-btn admin-btn--small ${openRound.kind === kind ? 'admin-btn--primary' : 'admin-btn--outline'}`}
                    aria-pressed={openRound.kind === kind}
                    disabled={disabled}
                    onClick={() => changeKind(openRound, kind)}
                  >
                    {kind === 'map' ? q.kindMap : q.kindChoice}
                  </button>
                ))}
              </div>
            </div>
            {openRound.kind === 'map' ? (
              <MapRoundForm
                key={openRound.id}
                round={openRound}
                onChange={updateRound}
                problems={roundProblems(open)}
                token={token}
                disabled={disabled}
              />
            ) : (
              <ChoiceRoundForm
                key={openRound.id}
                round={openRound}
                onChange={updateRound}
                problems={roundProblems(open)}
                token={token}
                disabled={disabled}
              />
            )}
          </section>
        ) : (
          <>
            {editable && !dirty && (
              <ImportQuiz
                disabled={disabled}
                onImport={(quiz) => {
                  setDraft(quiz)
                  setShowProblems(false)
                  setRestored(false)
                  setConflict(false)
                  setNotice({ tone: 'info', text: q.importNotice })
                }}
              />
            )}
            {import.meta.env.MODE === 'pages' && !dirty && (
              <div>
                <button className="admin-btn admin-btn--outline" type="button" onClick={() => exportQuestions(draft)}>
                  Export questions
                </button>
                <p className="admin-muted admin-small">
                  Keep a private copy for your live game. Includes answers and map pins. Add photos again on the live
                  site.
                </p>
              </div>
            )}
            <ol className="qe-list">
              {rounds.map((round, i) => (
                <RoundRow
                  key={round.id}
                  round={round}
                  index={i}
                  count={rounds.length}
                  token={token}
                  hasProblems={roundProblems(i).length > 0}
                  disabled={disabled}
                  onEdit={() => openRoundById(round.id)}
                  onCopy={() => copyAt(i)}
                  onMove={(by) => changeRounds((rs) => moveRound(rs, i, by))}
                  onDelete={() => setDeleting(round)}
                />
              ))}
            </ol>
            {rounds.length === 0 && <p className="admin-muted">{q.noRounds}</p>}
            <div className="qe-add">
              <button
                type="button"
                className="admin-btn admin-btn--outline"
                disabled={disabled}
                onClick={() => addRound(newMapRound())}
              >
                {q.addMap}
              </button>
              <button
                type="button"
                className="admin-btn admin-btn--outline"
                disabled={disabled}
                onClick={() => addRound(newChoiceRound())}
              >
                {q.addChoice}
              </button>
            </div>
          </>
        )}

        <div className="qe-save">
          {live.length > 0 && (
            <p className="admin-alert admin-alert--error" role="alert">
              {fixFirstText(live)}
            </p>
          )}
          {notice && (
            <p
              className={`admin-alert admin-alert--${notice.tone}`}
              role={notice.tone === 'error' ? 'alert' : 'status'}
            >
              {notice.text}
            </p>
          )}
          {live.length > 0 && (
            <ul className="qe-problems">
              {live.map((p) => (
                <li key={`${p.round}-${p.field}-${p.text}`}>
                  {p.round !== null && rounds[p.round] ? (
                    <button type="button" onClick={() => openRoundById(rounds[p.round ?? 0].id, true)}>
                      {p.text}
                    </button>
                  ) : (
                    p.text
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="qe-save__row">
            <span className="admin-small admin-muted">{dirty ? q.unsaved : q.allSaved}</span>
            {dirty && (
              <button
                type="button"
                className="admin-btn admin-btn--outline qe-save__discard"
                disabled={saving}
                onClick={() => setDiscarding(true)}
              >
                {q.discard}
              </button>
            )}
            <button
              type="button"
              className="admin-btn admin-btn--primary"
              disabled={disabled || !dirty}
              onClick={() => void save()}
            >
              {saving ? q.saving : q.save}
            </button>
          </div>
        </div>
      </QuizLanguages.Provider>
      {switching && (
        <ConfirmDialog
          confirm={{
            title: fmt(q.switchTitle, { kind: switching.kind === 'map' ? q.kindMap : q.kindChoice }),
            body: fmt(q.switchBody, { lost: switching.round.kind === 'map' ? q.lostMap : q.lostChoice }),
            ok: q.switchOk,
            danger: true,
          }}
          onCancel={() => setSwitching(null)}
          onOk={() => {
            updateRound(switchKind(switching.round, switching.kind))
            setSwitching(null)
          }}
        />
      )}

      {conflict && (
        <ConfirmDialog
          confirm={{ title: q.conflictTitle, body: q.conflictBody, ok: q.conflictOk, danger: true }}
          onCancel={() => setConflict(false)}
          onOk={() => void save(true)}
        />
      )}

      {discarding && (
        <ConfirmDialog
          confirm={{ title: q.discardTitle, body: q.discardBody, ok: q.discardOk, danger: true }}
          onCancel={() => setDiscarding(false)}
          onOk={discard}
        />
      )}

      {deleting && (
        <ConfirmDialog
          confirm={deleteConfirm(deleting, rounds.indexOf(deleting))}
          onCancel={() => setDeleting(null)}
          onOk={() => {
            changeRounds((rs) => rs.filter((r) => r.id !== deleting.id))
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}

const sameQuiz = (a: QuizDraft | null, b: QuizDraft | null) => JSON.stringify(a) === JSON.stringify(b)

// Photos in the demo belong to this tab. Their blob URLs cannot be reused on another device.
function exportQuestions(quiz: QuizDraft) {
  const questions = quiz.questions.map(({ media: _, ...question }) => question)
  const url = URL.createObjectURL(
    new Blob([JSON.stringify({ ...quiz, questions }, null, 2)], { type: 'application/json' }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'quiz.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// v2 also stores the saved quiz the draft was based on. The v1 key held only the draft, which could not
// tell when the server quiz had changed underneath it, so a v1 draft is dropped rather than restored.
const DRAFT_KEY = 'quiz-editor-draft-v2'
const V1_DRAFT_KEY = 'quiz-editor-draft'

interface StoredDraft {
  basedOn: QuizDraft
  draft: QuizDraft
}

type StoredOutcome = { kind: 'none' } | { kind: 'restored'; draft: QuizDraft } | { kind: 'stale' }

/** Unsaved edits survive a logout, a closed tab or a crash. This browser only; the server copy is untouched. */
function storeDraft(stored: StoredDraft | null) {
  if (import.meta.env.MODE === 'pages') return
  try {
    if (stored) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(stored))
    else window.localStorage.removeItem(DRAFT_KEY)
  } catch {
    // Storage can be blocked in private browsing; the draft then lives only until the page closes.
  }
}

/**
 * Brings back last time's unsaved edits, but only on top of the same saved quiz they started from.
 * If the quiz was saved since (another device, a script), restoring would quietly undo that save.
 */
function takeStoredDraft(saved: QuizDraft): StoredOutcome {
  if (import.meta.env.MODE === 'pages') return { kind: 'none' }
  try {
    const hadV1 = window.localStorage.getItem(V1_DRAFT_KEY) !== null
    window.localStorage.removeItem(V1_DRAFT_KEY)
    const raw = window.localStorage.getItem(DRAFT_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!isStoredDraft(parsed)) return hadV1 ? { kind: 'stale' } : { kind: 'none' }
    if (sameQuiz(parsed.draft, saved)) return { kind: 'none' }
    if (!sameQuiz(parsed.basedOn, saved)) {
      window.localStorage.removeItem(DRAFT_KEY)
      return { kind: 'stale' }
    }
    return { kind: 'restored', draft: parsed.draft }
  } catch {
    return { kind: 'none' }
  }
}

/** A loose check: the editor and QuizSchema validate every field before anything is saved. */
function isQuizDraft(value: unknown): value is QuizDraft {
  return typeof value === 'object' && value !== null && 'questions' in value && Array.isArray(value.questions)
}

function isStoredDraft(value: unknown): value is StoredDraft {
  return (
    typeof value === 'object' &&
    value !== null &&
    'basedOn' in value &&
    'draft' in value &&
    isQuizDraft(value.basedOn) &&
    isQuizDraft(value.draft)
  )
}

/** "Not saved yet: 7 things to fix in rounds 1 and 6." */
function fixFirstText(problems: QuizProblem[]): string {
  const numbers = [...new Set(problems.flatMap((p) => (p.round === null ? [] : [p.round + 1])))].sort((a, b) => a - b)
  const rounds =
    numbers.length === 0
      ? q.theQuiz
      : numbers.length === 1
        ? fmt(q.roundN, { n: numbers[0] })
        : fmt(q.roundsN, { list: numbers.slice(0, -1).join(', '), last: numbers[numbers.length - 1] })
  const summary = problems.length === 1 ? fmt(q.fixOne, { rounds }) : fmt(q.fixMany, { n: problems.length, rounds })
  return numbers.length > 0 ? `${summary} ${q.tapToGo}` : summary
}

function deleteConfirm(round: RoundDraft, index: number): Confirm {
  return {
    title: fmt(q.deleteTitle, { n: index + 1 }),
    body: pick('en', round.prompt).trim() ? `“${pick('en', round.prompt).trim()}” ${q.deleteBody}` : q.deleteBody,
    ok: q.deleteOk,
    danger: true,
  }
}
