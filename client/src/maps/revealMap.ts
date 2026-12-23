import { googleUsable, createGoogleRevealMap } from './googleScreenMap'
import type { RevealMapArgs } from './revealOverlay'
import { createRevealMap } from './screenMap'
import { MapConfigSchema } from './useMapProvider'

// Which map draws the big screen's reveal: Google when the server has a key, otherwise OpenStreetMap.
// If Google fails part way (a refused key shows up only after the map has drawn), the reveal starts
// again on OpenStreetMap in the same place.

type MapChoice = { provider: 'osm' } | { provider: 'google'; apiKey: string; mapId: string }

let config: Promise<MapChoice> | null = null

function mapChoice(): Promise<MapChoice> {
  if (import.meta.env.MODE === 'pages') return Promise.resolve({ provider: 'osm' })
  config ??= fetch('/api/config')
    .then((res) => res.json())
    .then((body: unknown): MapChoice => {
      const parsed = MapConfigSchema.safeParse(body)
      return parsed.success ? parsed.data.map : { provider: 'osm' }
    })
    .catch((): MapChoice => {
      config = null
      return { provider: 'osm' }
    })
  return config
}

/** Draws the reveal into `host`. Returns a destroy function. */
export function showRevealMap(host: HTMLElement, args: RevealMapArgs): () => void {
  let stopped = false
  let destroy = () => {}
  const openStreetMap = () => {
    destroy()
    destroy = createRevealMap(host, args)
  }
  void mapChoice().then((choice) => {
    if (stopped) return
    if (choice.provider === 'osm' || !googleUsable()) return openStreetMap()
    destroy = createGoogleRevealMap(host, args, choice, (error) => {
      console.warn('Google Maps unavailable on the big screen, using OpenStreetMap', error)
      if (!stopped) openStreetMap()
    })
  })
  return () => {
    stopped = true
    destroy()
  }
}
