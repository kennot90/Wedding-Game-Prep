import { LangSchema, languageTag } from '../../shared/quiz'
import { Component, type ReactNode } from 'react'
import { t } from '../../shared/i18n'

// Last line of defence: an error anywhere in a page shows this instead of a blank white screen.
// All languages, because the guest's language choice may be part of what broke.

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
        {LangSchema.options.map((lang) => (
          <section key={lang} lang={languageTag(lang)}>
            <h1>{t(lang, 'crashTitle')}</h1>
            <p>{t(lang, 'crashBody')}</p>
          </section>
        ))}
        <button type="button" className="crash__reload" onClick={() => window.location.reload()}>
          {LangSchema.options.map((lang) => t(lang, 'crashReload')).join(' · ')}
        </button>
      </main>
    )
  }
}
