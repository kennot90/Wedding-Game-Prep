import { t } from '../../../../shared/i18n'
import type { Me } from '../../../../shared/protocol'
import { LanguagePicker, useLang, useQuizLanguages } from '../../lang'

/** Top strip on every play screen: who you are and your score, plus the language toggle. */
export function PlayBar({ me, reconnecting }: { me: Me | null; reconnecting: boolean }) {
  const { lang } = useLang()
  const languages = useQuizLanguages()
  return (
    <header className="play__bar">
      {me ? (
        <p className="play__me">
          <span className="play__name">{me.name}</span>
          <span className="play__score">{t(lang, 'points', { points: me.score.toLocaleString() })}</span>
        </p>
      ) : (
        <p className="play__brand">{t(lang, 'appName')}</p>
      )}
      <LanguagePicker languages={languages} />
      {reconnecting && (
        <p className="play__banner" role="status">
          {t(lang, 'reconnecting')}
        </p>
      )}
    </header>
  )
}
