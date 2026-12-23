import { useEffect, useState } from 'react'
import { z } from 'zod'
import { googleProvider } from './google'
import { osmProvider } from './osm'
import type { MapProvider } from './provider'

export const MapConfigSchema = z.object({
  map: z.discriminatedUnion('provider', [
    z.object({ provider: z.literal('osm') }),
    z.object({ provider: z.literal('google'), apiKey: z.string().min(1), mapId: z.string().min(1) }),
  ]),
})

// Google if the server has a key, otherwise OpenStreetMap. If Google fails on the day (network, quota,
// a refused key), every map and search box on the page switches to OpenStreetMap so guests can still play.

let googleFailed = false
const onGoogleFailed = new Set<() => void>()

function switchToOpenStreetMap(error: unknown) {
  if (googleFailed) return
  console.warn('Google Maps unavailable, using OpenStreetMap', error)
  googleFailed = true
  for (const listener of onGoogleFailed) listener()
}

/** Google, with any failure to draw a map also switching the page over. */
function guardedGoogle(apiKey: string, mapId: string): MapProvider {
  const google = googleProvider(apiKey, mapId, () => switchToOpenStreetMap(new Error('Google refused the key')))
  return {
    createMap: (args) =>
      google.createMap(args).catch((error: unknown) => {
        switchToOpenStreetMap(error)
        throw error
      }),
    search: (args) => google.search(args),
  }
}

let configured: Promise<MapProvider> | null = null

function configuredProvider(): Promise<MapProvider> {
  if (import.meta.env.MODE === 'pages') return Promise.resolve(osmProvider)
  configured ??= fetch('/api/config')
    .then((res) => res.json())
    .then((body: unknown) => {
      const parsed = MapConfigSchema.safeParse(body)
      if (!parsed.success || parsed.data.map.provider === 'osm') return osmProvider
      return guardedGoogle(parsed.data.map.apiKey, parsed.data.map.mapId)
    })
    .catch(() => osmProvider)
  return configured
}

/**
 * The map provider for guests and the quiz editor; null for the moment it takes to read the server config.
 * It changes to OpenStreetMap if Google fails, and maps built with usePinMap rebuild themselves on that change.
 */
export function useMapProvider(): MapProvider | null {
  const [provider, setProvider] = useState<MapProvider | null>(null)
  useEffect(() => {
    let live = true
    const choose = () => void configuredProvider().then((p) => live && setProvider(googleFailed ? osmProvider : p))
    choose()
    onGoogleFailed.add(choose)
    return () => {
      live = false
      onGoogleFailed.delete(choose)
    }
  }, [])
  return provider
}
