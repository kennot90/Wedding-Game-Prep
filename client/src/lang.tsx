import { createContext, useContext, useState, type ReactNode } from 'react'
import { defaultLanguages, LangSchema, languageNames, languageTag, type Lang } from '../../shared/quiz'

export const QuizLanguages = createContext<Lang[]>(defaultLanguages)
export const useQuizLanguages = () => useContext(QuizLanguages)
const STORAGE_KEY = 'lang'

/** ?lang= wins (QR codes can carry it), then the guest's last choice, then English. */
export function initialLang(search: string, stored: string | null): Lang {
  const fromUrl = LangSchema.safeParse(new URLSearchParams(search).get('lang'))
  if (fromUrl.success) return fromUrl.data
  const fromStorage = LangSchema.safeParse(stored)
  return fromStorage.success ? fromStorage.data : 'en'
}

function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

const LangContext = createContext<{ lang: Lang; setLang: (lang: Lang) => void } | null>(null)

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState(() => initialLang(window.location.search, readStored()))
  const setLang = (next: Lang) => {
    setLangState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Private browsing can block storage. The choice still holds for this visit.
    }
  }
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>
}

export function useLang() {
  const value = useContext(LangContext)
  if (!value) throw new Error('useLang must be used inside LangProvider')
  return value
}

export function LanguagePicker({ languages = LangSchema.options }: { languages?: Lang[] }) {
  const { lang, setLang } = useLang()
  return (
    <select
      className="language-picker"
      value={lang}
      aria-label="Language / 语言 / Idioma / ဘာသာစကား"
      onChange={(e) => setLang(LangSchema.parse(e.currentTarget.value))}
    >
      {languages.map((code) => (
        <option key={code} lang={languageTag(code)} value={code}>
          {languageNames[code]}
        </option>
      ))}
    </select>
  )
}

export function GuestLanguages({ languages, children }: { languages: Lang[]; children: ReactNode }) {
  const { lang, setLang } = useLang()
  return (
    <QuizLanguages.Provider value={languages}>
      <LangContext.Provider value={{ lang: languages.includes(lang) ? lang : languages[0], setLang }}>
        {children}
      </LangContext.Provider>
    </QuizLanguages.Provider>
  )
}
