import maplibregl, { type ExpressionSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { z } from 'zod'
import type { Lang, LatLng } from '../../../shared/quiz'
import {
  normalizeLatLng,
  revealPadding,
  unwrapNear,
  type CreateMapArgs,
  type MapProvider,
  type MapView,
  type PlaceSuggestion,
  type SearchArgs,
} from './provider'

// OpenStreetMap data from OpenFreeMap (free vector tiles, no key), drawn with MapLibre,
// searched through Photon (komoot). CARTO's free raster tiles now require an API key.

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const PHOTON_URL = 'https://photon.komoot.io/api/'
const REVEAL_SOURCE = 'reveal-line'

export const LABELS: Record<Lang, ExpressionSpecification> = {
  en: ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']],
  es: ['coalesce', ['get', 'name:es'], ['get', 'name'], ['get', 'name:latin']],
  my: ['coalesce', ['get', 'name:my'], ['get', 'name:en'], ['get', 'name'], ['get', 'name:latin']],
  zh: ['coalesce', ['get', 'name:zh'], ['get', 'name:zh-Hans'], ['get', 'name'], ['get', 'name:latin']],
}

/** A guide line's label. It never takes taps, so a guest can drop a pin right on it. */
export function guideLabelElement(text: string): HTMLElement {
  const el = document.createElement('div')
  el.className = 'map-guide'
  el.textContent = text
  return el
}

/** Points along a line of latitude, close enough that neither library cuts the corner between them. */
export const guideLongitudes = Array.from({ length: 73 }, (_, i) => -180 + i * 5)

export function pinElement(variant: 'guess' | 'answer'): HTMLElement {
  const el = document.createElement('div')
  el.className = `pin pin--${variant}`
  return el
}

/**
 * MapLibre places a marker by setting position and transform on the element it is given. The pin
 * sets both itself (for its drop animation), so it needs a plain wrapper for MapLibre to move.
 */
function markerElement(variant: 'guess' | 'answer'): HTMLElement {
  const root = document.createElement('div')
  root.append(pinElement(variant))
  return root
}

const toLatLng = (p: maplibregl.LngLat): LatLng => normalizeLatLng(p.lat, p.lng)
const toLngLat = (p: LatLng): [number, number] => [p.lng, p.lat]

export function applyLabelLanguage(map: maplibregl.Map, lang: Lang) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'symbol' && map.getLayoutProperty(layer.id, 'text-field') !== undefined) {
      map.setLayoutProperty(layer.id, 'text-field', LABELS[lang])
    }
  }
}

async function createMap({ el, center, zoom, lang, onPick }: CreateMapArgs): Promise<MapView> {
  const map = new maplibregl.Map({
    container: el,
    style: STYLE_URL,
    center: toLngLat(center),
    zoom,
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
    // CJK labels render from the phone's own fonts instead of downloading glyph files.
    localIdeographFontFamily: "'Noto Sans SC', 'PingFang SC', sans-serif",
  })
  map.touchZoomRotate.disableRotation()
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right')
  let editable = true
  // Listen before the style has loaded: the map is already on screen, and a guest who taps the moment
  // the round opens would otherwise lose that tap.
  map.on('click', (e: maplibregl.MapMouseEvent) => editable && onPick(toLatLng(e.lngLat)))
  await map.once('load')
  applyLabelLanguage(map, lang)

  const guess = new maplibregl.Marker({ element: markerElement('guess'), anchor: 'bottom', draggable: true })
  guess.on('dragend', () => editable && onPick(toLatLng(guess.getLngLat())))

  const answer = new maplibregl.Marker({ element: markerElement('answer'), anchor: 'bottom' })
  let guessShown = false
  let revealed: string | null = null

  map.addSource('guides', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({
    id: 'guides',
    type: 'line',
    source: 'guides',
    paint: { 'line-color': '#2f6fb0', 'line-width': 2.5, 'line-dasharray': [3, 2] },
  })
  let guideLabels: { lat: number; marker: maplibregl.Marker }[] = []
  const placeGuideLabels = () => {
    const lng = map.getCenter().lng
    for (const g of guideLabels) g.marker.setLngLat([lng, g.lat])
  }
  map.on('moveend', placeGuideLabels)

  return {
    setGuess(position) {
      if (!position) {
        guess.remove()
        guessShown = false
        return
      }
      guess.setLngLat(toLngLat(position))
      if (!guessShown) guess.addTo(map)
      guessShown = true
    },
    setEditable(next) {
      editable = next
      guess.setDraggable(next)
    },
    setGuides(guides) {
      const source = map.getSource('guides')
      if (source instanceof maplibregl.GeoJSONSource)
        source.setData({
          type: 'FeatureCollection',
          features: guides.map((g) => ({
            type: 'Feature',
            properties: {},
            geometry: { type: 'LineString', coordinates: guideLongitudes.map((lng) => [lng, g.lat]) },
          })),
        })
      for (const g of guideLabels) g.marker.remove()
      guideLabels = guides.map((g) => ({
        lat: g.lat,
        marker: new maplibregl.Marker({ element: guideLabelElement(g.label), anchor: 'bottom' })
          .setLngLat([map.getCenter().lng, g.lat])
          .addTo(map),
      }))
    },
    focus(position, z) {
      map.flyTo({ center: toLngLat(position), zoom: z, duration: 800 })
    },
    reveal({ answer: a, guess: g }) {
      const key = JSON.stringify([a, g])
      if (revealed === key) return
      revealed = key
      editable = false
      guess.setDraggable(false)
      answer.setLngLat(toLngLat(a)).addTo(map)
      if (map.getLayer(REVEAL_SOURCE)) map.removeLayer(REVEAL_SOURCE)
      if (map.getSource(REVEAL_SOURCE)) map.removeSource(REVEAL_SOURCE)
      if (!g) {
        map.flyTo({ center: toLngLat(a), zoom: Math.max(map.getZoom(), 4) })
        return
      }
      const near = unwrapNear(g, a)
      map.addSource(REVEAL_SOURCE, {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: [toLngLat(near), toLngLat(a)] },
        },
      })
      map.addLayer({
        id: REVEAL_SOURCE,
        type: 'line',
        source: REVEAL_SOURCE,
        paint: { 'line-color': '#c98aa0', 'line-width': 3, 'line-dasharray': [2, 2] },
      })
      const bounds = new maplibregl.LngLatBounds(toLngLat(near), toLngLat(near)).extend(toLngLat(a))
      const { clientWidth, clientHeight } = map.getContainer()
      map.fitBounds(bounds, { padding: revealPadding(clientWidth, clientHeight), maxZoom: 15, duration: 900 })
    },
    destroy() {
      map.remove()
    },
  }
}

const PhotonResponseSchema = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({
        osm_id: z.number(),
        name: z.string().optional(),
        street: z.string().optional(),
        city: z.string().optional(),
        state: z.string().optional(),
        country: z.string().optional(),
      }),
    }),
  ),
})

async function search({ query, lang, near, signal }: SearchArgs): Promise<PlaceSuggestion[]> {
  const url = new URL(PHOTON_URL)
  url.searchParams.set('q', query)
  url.searchParams.set('limit', '6')
  url.searchParams.set('lat', String(near.lat))
  url.searchParams.set('lon', String(near.lng))
  url.searchParams.set('lang', lang)
  let res = await fetch(url, { signal })
  // A Photon server can reject languages absent from its index. Retry with local place names.
  if (res.status === 400) {
    url.searchParams.set('lang', 'default')
    res = await fetch(url, { signal })
  }
  if (!res.ok) throw new Error(`Photon search failed with ${res.status}`)
  const { features } = PhotonResponseSchema.parse(await res.json())

  return features.map(({ geometry, properties: p }, i) => {
    const [lng, lat] = geometry.coordinates
    const detail = [p.street, p.city, p.state, p.country].filter(Boolean).join(', ')
    return {
      id: `${p.osm_id}-${i}`,
      name: p.name ?? detail,
      detail: p.name ? detail : '',
      locate: async () => normalizeLatLng(lat, lng),
    }
  })
}

export const osmProvider: MapProvider = { createMap, search }
