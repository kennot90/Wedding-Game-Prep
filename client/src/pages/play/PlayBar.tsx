import { t } from '../../../../shared/i18n'
import type { Me } from '../../../../shared/protocol'
import type { Lang } from '../../../../shared/quiz'
import { useLang } from '../../lang'

const LANG_LABELS: Record<Lang, string> = { en: 'EN', zh: '中文' }

/** Top strip on every play screen: who you are and your score, plus the language toggle. */
export function PlayBar({ me, reconnecting }: { me: Me | null; reconnecting: boolean }) {
  const { lang, setLang } = useLang()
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
      <div className="segmented" role="group" aria-label="Language / 语言">
        {(['en', 'zh'] as const).map((l) => (
          <button
            key={l}
            type="button"
            className={l === lang ? 'active' : ''}
            aria-pressed={l === lang}
            onClick={() => setLang(l)}
          >
            {LANG_LABELS[l]}
          </button>
        ))}
      </div>
      {reconnecting && (
        <p className="play__banner" role="status">
          {t(lang, 'reconnecting')}
        </p>
      )}
    </header>
  )
}
