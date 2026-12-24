import { t } from '../../../shared/i18n'
import { Link } from 'react-router-dom'
import { useLang } from '../lang'

export function NotFound() {
  const { lang } = useLang()
  return (
    <main className="not-found">
      <h1>{t(lang, 'pageMissing')}</h1>
      <Link to="/play">{t(lang, 'goToGame')}</Link>
    </main>
  )
}
