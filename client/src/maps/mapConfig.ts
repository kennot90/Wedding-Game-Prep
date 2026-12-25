import { z } from 'zod'
import { MapConfigSchema, type MapConfig } from '../../../shared/protocol'
import type { Lang } from '../../../shared/quiz'

const configSchema = z.object({ map: MapConfigSchema })
const osm: MapConfig = { provider: 'osm' }
let configured: Promise<MapConfig> | undefined
let failed = false
const listeners = new Set<() => void>()

function readConfig(): Promise<MapConfig> {
  if (import.meta.env.MODE === 'pages' || failed) return Promise.resolve(osm)
  configured ??= fetch('/api/config')
    .then(async (res) => {
      if (!res.ok) throw new Error('Map settings unavailable')
      return configSchema.parse(await res.json()).map
    })
    .catch(() => {
      configured = undefined
      return osm
    })
  return configured
}

// Google fixes the label language for the whole page. Use a localised OSM map after a language
// switch rather than reloading a host's unsaved work or interrupting a round.
export function watchMaps(lang: Lang, show: (config: MapConfig) => void) {
  let live = true
  const fallback = () => show(osm)
  void readConfig().then((config) => {
    if (!live) return
    if (config.provider === 'osm' || failed || (loadedLang && loadedLang !== lang)) return fallback()
    listeners.add(fallback)
    show(config)
  })
  return () => {
    live = false
    listeners.delete(fallback)
  }
}

export function mapFailed(error: unknown) {
  if (failed) return
  failed = true
  console.warn('Google Maps unavailable, using OpenStreetMap', error)
  for (const fallback of listeners) fallback()
  listeners.clear()
}

const CALLBACK = '__onGoogleMapsReady'

declare global {
  interface Window {
    [CALLBACK]?: () => void
    /** Google calls this when it refuses the key (wrong website, billing, API off), after loading fine. */
    gm_authFailure?: () => void
  }
}

let loading: Promise<void> | null = null
let loadedLang: Lang | null = null

/** The language Google's labels loaded in; null until a Google map loads. See `reloadForMapLanguage`. */
export const googleLabelLanguage = (): Lang | null => loadedLang

/** Google fixes label language when its script loads, so the first language used wins until a reload. */
export function loadGoogleMaps(apiKey: string, lang: Lang, libraries: 'marker' | 'places,marker'): Promise<void> {
  loadedLang ??= lang
  loading ??= new Promise<void>((resolve, reject) => {
    window.gm_authFailure = () => mapFailed(new Error('Google refused the key'))
    const script = document.createElement('script')
    const timer = window.setTimeout(() => fail(new Error('Google Maps took too long to load')), 10_000)
    const fail = (error: Error) => {
      window.clearTimeout(timer)
      script.remove()
      loading = null
      loadedLang = null
      reject(error)
    }
    window[CALLBACK] = () => {
      window.clearTimeout(timer)
      resolve()
    }
    const url = new URL('https://maps.googleapis.com/maps/api/js')
    url.searchParams.set('key', apiKey)
    // Quarterly changes four times a year rather than every week, so the map can't shift under us near the day.
    url.searchParams.set('v', 'quarterly')
    url.searchParams.set('libraries', libraries)
    url.searchParams.set('language', googleLanguage(lang))
    url.searchParams.set('loading', 'async')
    url.searchParams.set('callback', CALLBACK)
    script.src = url.toString()
    script.async = true
    script.onerror = () => fail(new Error('Google Maps script failed to load'))
    document.head.append(script)
  })
  return loading
}

export const googleLanguage = (lang: Lang) => (lang === 'zh' ? 'zh-CN' : lang)
