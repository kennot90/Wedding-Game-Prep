import { Component, type ReactNode } from 'react'
import { t } from '../../shared/i18n'

// Last line of defence: an error anywhere in a page shows this instead of a blank white screen.
// Both languages, because the guest's language choice may be part of what broke.

export class CrashScreen extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false }

  static getDerivedStateFromError() {
    return { crashed: true }
  }

  componentDidCatch(error: unknown) {
    console.error('page crashed', error)
  }

  render() {
    if (!this.state.crashed) return this.props.children
    return (
      <main className="crash" role="alert">
        <h1>{t('en', 'crashTitle')}</h1>
        <p lang="zh-Hans">{t('zh', 'crashTitle')}</p>
        <p>
          {t('en', 'crashBody')}
          <br />
          <span lang="zh-Hans">{t('zh', 'crashBody')}</span>
        </p>
        <button type="button" className="crash__reload" onClick={() => window.location.reload()}>
          {t('en', 'crashReload')} · {t('zh', 'crashReload')}
        </button>
      </main>
    )
  }
}
