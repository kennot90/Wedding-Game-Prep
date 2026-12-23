import { useEffect, useRef, useState } from 'react'
import type { MapProvider, PlaceSuggestion } from '../maps/provider'
import { t } from '../../../shared/i18n'
import type { Lang, LatLng } from '../../../shared/quiz'

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'results'; items: PlaceSuggestion[] }
  | { status: 'error' }

interface Props {
  provider: MapProvider
  lang: Lang
  near: LatLng
  onLocate: (position: LatLng) => void
}

const DEBOUNCE_MS = 300
const MIN_QUERY_LENGTH = 2

export function SearchBox({ provider, lang, near, onLocate }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<SearchState>({ status: 'idle' })

  useEffect(() => {
    const trimmed = query.trim()
    if (!open || trimmed.length < MIN_QUERY_LENGTH) {
      setState({ status: 'idle' })
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setState({ status: 'loading' })
      try {
        const items = await provider.search({ query: trimmed, lang, near, signal: controller.signal })
        setState({ status: 'results', items })
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' })
      }
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, open, provider, lang, near])

  // Bumped on every pick and when the box goes away (answer locked), so a slow lookup cannot move the pin later.
  const pick = useRef(0)
  useEffect(
    () => () => {
      pick.current += 1
    },
    [],
  )

  async function choose(item: PlaceSuggestion) {
    setQuery(item.name)
    setOpen(false)
    inputRef.current?.blur()
    const id = ++pick.current
    try {
      const position = await item.locate()
      if (id === pick.current) onLocate(position)
    } catch {
      if (id === pick.current) setState({ status: 'error' })
    }
  }

  return (
    <div className="search">
      <input
        ref={inputRef}
        className="search__input"
        type="search"
        enterKeyHint="search"
        placeholder={t(lang, 'searchPlaceholder')}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        // Suggestions keep focus in the box (mousedown is prevented), so a blur means a tap elsewhere.
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      />
      {open && state.status !== 'idle' && (
        <ul className="search__list">
          {state.status === 'loading' && <li className="search__note">{t(lang, 'searching')}</li>}
          {state.status === 'error' && <li className="search__note">{t(lang, 'noResults')}</li>}
          {state.status === 'results' && state.items.length === 0 && (
            <li className="search__note">{t(lang, 'noResults')}</li>
          )}
          {state.status === 'results' &&
            state.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="search__item"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(item)}
                >
                  <span className="search__name">{item.name}</span>
                  {item.detail && <span className="search__detail">{item.detail}</span>}
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  )
}
