import { useEffect, useRef, useState } from 'react'
import type { MapProvider, MapView } from '../maps/provider'
import type { Lang, LatLng } from '../../../shared/quiz'

interface Args {
  /** null while the server config says which map to use; the map mounts once it is known. */
  provider: MapProvider | null
  lang: Lang
  center: LatLng
  zoom: number
  onPick: (position: LatLng) => void
}

type MapState = { status: 'loading' } | { status: 'ready'; view: MapView } | { status: 'error'; message: string }

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Map libraries can throw mid-game (Google's markers have, when its key was refused). React would then
 * blank the whole phone, so a failing call marks just this map as unavailable and the round carries on.
 */
function guarded(view: MapView, onError: (error: unknown) => void): MapView {
  const safely =
    <A extends unknown[]>(call: (...args: A) => void) =>
    (...args: A) => {
      try {
        call(...args)
      } catch (error) {
        onError(error)
      }
    }
  return {
    setGuess: safely(view.setGuess),
    setEditable: safely(view.setEditable),
    setGuides: safely(view.setGuides),
    focus: safely(view.focus),
    reveal: safely(view.reveal),
    destroy: safely(view.destroy),
  }
}

/** Mounts a provider map into the returned ref. The caller remounts (via `key`) to change the starting view. */
export function usePinMap({ provider, lang, center, zoom, onPick }: Args) {
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<MapState>({ status: 'loading' })
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick

  useEffect(() => {
    const host = ref.current
    if (!host || !provider) return
    // Each effect run gets its own container. StrictMode runs effects twice, and a map
    // library cannot initialise twice in one element or safely share it with a dying instance.
    const el = document.createElement('div')
    el.className = 'map__canvas'
    host.append(el)
    // A language change rebuilds the map: forget the old view so nothing calls into a destroyed map.
    setState({ status: 'loading' })
    let cancelled = false
    let view: MapView | null = null
    provider
      .createMap({ el, center, zoom, lang, onPick: (p) => onPickRef.current(p) })
      .then((created) => {
        const safe = guarded(created, (error) => {
          console.error('map call failed', error)
          if (!cancelled) setState({ status: 'error', message: messageOf(error) })
        })
        if (cancelled) return safe.destroy()
        view = safe
        setState({ status: 'ready', view: safe })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: messageOf(error) })
      })
    return () => {
      cancelled = true
      view?.destroy()
      el.remove()
    }
    // center and zoom are only the starting view; changing them later must not rebuild the map.
  }, [provider, lang])

  return { ref, state }
}
