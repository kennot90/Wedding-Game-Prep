import { t, type StringKey } from '../../../../shared/i18n'
import { NICKNAME_MAX } from '../../../../shared/protocol'
import { languageTag, languageNames, type Lang } from '../../../../shared/quiz'
import { useLang, useQuizLanguages } from '../../lang'
import { nicknameProblem, type JoinError, type NameIntro } from './join'

/** Step 1. Shown in all languages, since the guest has not chosen yet. */
export function LanguageStep({ onPicked }: { onPicked: () => void }) {
  const { lang, setLang } = useLang()
  const languages = useQuizLanguages()
  const choose = (lang: Lang) => {
    setLang(lang)
    onPicked()
  }
  return (
    <main className="play__body">
      <section className="play-card play-card--center">
        <div className="play-rings" aria-hidden />
        <h1 className="play-title">{t(lang, 'chooseLanguage')}</h1>
        <div className="play-langs">
          {languages.map((code) => (
            <button
              key={code}
              type="button"
              className="play-lang"
              lang={languageTag(code)}
              onClick={() => choose(code)}
            >
              {languageNames[code]}
            </button>
          ))}
        </div>
      </section>
    </main>
  )
}

const ERROR_TEXT: Record<JoinError, StringKey> = {
  'room-not-found': 'errorRoomNotFound',
  invalid: 'errorInvalid',
  kicked: 'kickedTitle',
  timeout: 'errorTimeout',
  // Shown as the heading (NameIntro), never as an error; listed so every error has text.
  'new-game': 'newGameTitle',
}

interface NameProps {
  name: string
  intro: NameIntro
  error: JoinError | null
  busy: boolean
  onChange: (name: string) => void
  onSubmit: () => void
  onBack: () => void
}

/** Step 2. The name shows on the big screen; CJK and emoji are welcome. */
export function NameStep({ name, intro, error, busy, onChange, onSubmit, onBack }: NameProps) {
  const { lang } = useLang()
  const problem = nicknameProblem(name)
  return (
    <main className="play__body">
      <form
        className="play-card"
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy) onSubmit()
        }}
      >
        <button type="button" className="play-back" onClick={onBack} disabled={busy}>
          ‹ {t(lang, 'back')}
        </button>
        {intro === 'new-game' ? (
          <div className="play-newgame">
            <h1 className="play-title">{t(lang, 'newGameTitle')}</h1>
            <p className="play-lead">{t(lang, 'newGameBody')}</p>
            <label className="play-label" htmlFor="play-name">
              {t(lang, 'nameTitle')}
            </label>
          </div>
        ) : (
          <h1 className="play-title">
            <label htmlFor="play-name">{t(lang, 'nameTitle')}</label>
          </h1>
        )}
        <input
          id="play-name"
          className="play-input"
          value={name}
          maxLength={NICKNAME_MAX}
          autoComplete="nickname"
          autoCapitalize="words"
          enterKeyHint="go"
          placeholder={t(lang, 'namePlaceholder')}
          autoFocus={intro === 'welcome'}
          disabled={busy}
          onChange={(e) => onChange(e.target.value)}
        />
        <p className="play-hint">
          {problem === 'too-long' ? t(lang, 'nameTooLong', { max: NICKNAME_MAX }) : t(lang, 'nameHint')}
        </p>
        {error && (
          <p className="play-error" role="alert">
            {t(lang, ERROR_TEXT[error])}
          </p>
        )}
        <button type="submit" className="button button--primary" disabled={busy || problem !== null}>
          {busy ? t(lang, 'joining') : t(lang, 'join')}
        </button>
      </form>
    </main>
  )
}

/** Finding the room, connecting, or a dead end with one way out (Retry, Play here). */
export function StatusStep({ text, action }: { text: StringKey; action?: { label: StringKey; onClick: () => void } }) {
  const { lang } = useLang()
  return (
    <main className="play__body">
      <section className="play-card play-card--center">
        {!action && <div className="play-spinner" aria-hidden />}
        <p className="play-lead" role="status">
          {t(lang, text)}
        </p>
        {action && (
          <button type="button" className="button button--primary" onClick={action.onClick}>
            {t(lang, action.label)}
          </button>
        )}
      </section>
    </main>
  )
}
