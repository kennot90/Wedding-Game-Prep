import { useEffect, useState } from 'react'
import type { Lang } from '../../../shared/quiz'
import { googleProvider } from './google'
import { mapFailed, watchMaps } from './mapConfig'
import { osmProvider } from './osm'
import type { MapProvider } from './provider'

function guardedGoogle(apiKey: string, mapId: string): MapProvider {
  const google = googleProvider(apiKey, mapId)
  return {
    createMap: (args) =>
      google.createMap(args).catch((error: unknown) => {
        mapFailed(error)
        throw error
      }),
    search: google.search,
  }
}

export function useMapProvider(lang: Lang): MapProvider | null {
  const [active, setActive] = useState<{ lang: Lang; provider: MapProvider } | null>(null)
  useEffect(
    () =>
      watchMaps(lang, (config) => {
        const provider = config.provider === 'osm' ? osmProvider : guardedGoogle(config.apiKey, config.mapId)
        setActive({ lang, provider })
      }),
    [lang],
  )
  return active?.lang === lang ? active.provider : null
}
