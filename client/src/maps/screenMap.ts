import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { LatLng } from '../../../shared/quiz'
import { STYLE_URL, applyLabelLanguage } from './osm'
import { MAX_ZOOM_256, playReveal, type RevealEngine, type RevealMapArgs } from './revealOverlay'

// The projector's reveal map on OpenStreetMap (MapLibre). Used when there is no Google key, and as the
// fallback when Google refuses the key or fails to load. Display only: no interaction.

const MAX_ZOOM = MAX_ZOOM_256 - 1
const TILE_SIZE = 512
const EARTH_CIRCUMFERENCE_M = 40_075_016.686
const DRAWN_WAIT_MS = 2500
const toLngLat = (p: LatLng): [number, number] => [p.lng, p.lat]

function boundsOf(points: LatLng[]): maplibregl.LngLatBounds {
  const first = points[0]!
  return points.reduce((b, p) => b.extend(toLngLat(p)), new maplibregl.LngLatBounds(toLngLat(first), toLngLat(first)))
}

/** Draws the reveal into `host`. Returns a destroy function. */
export function createRevealMap(host: HTMLElement, args: RevealMapArgs): () => void {
  const layer = document.createElement('div')
  layer.className = 'scr-reveal-engine'
  const container = document.createElement('div')
  container.className = 'scr-reveal-engine__map'
  layer.append(container)
  host.append(layer)
  const map = new maplibregl.Map({
    container,
    style: STYLE_URL,
    bounds: boundsOf(args.close),
    fitBoundsOptions: { maxZoom: MAX_ZOOM },
    interactive: false,
    attributionControl: { compact: false },
    localIdeographFontFamily: "'Noto Sans SC', 'PingFang SC', sans-serif",
  })
  const aborted = new AbortController()
  const engine: RevealEngine = {
    size: () => ({ w: container.clientWidth, h: container.clientHeight }),
    project: (p) => map.project(toLngLat(p)),
    metresPerPixel: () =>
      (EARTH_CIRCUMFERENCE_M * Math.cos((map.getCenter().lat * Math.PI) / 180)) / (TILE_SIZE * 2 ** map.getZoom()),
    fit(points, padding, ms) {
      const camera = map.cameraForBounds(boundsOf(points), { padding, maxZoom: MAX_ZOOM })
      if (!camera) return Promise.resolve()
      if (ms === 0) {
        map.jumpTo(camera)
        return Promise.resolve()
      }
      const arrived = new Promise<void>((resolve) => void map.once('moveend', () => resolve()))
      map.easeTo({ ...camera, duration: ms, easing: easeInOut })
      return arrived
    },
    drawn: () =>
      new Promise<void>((resolve) => {
        map.once('idle', () => resolve())
        window.setTimeout(resolve, DRAWN_WAIT_MS)
      }),
    addMarker(el, at, anchor, z) {
      el.style.zIndex = String(z)
      new maplibregl.Marker({ element: el, anchor }).setLngLat(toLngLat(at)).addTo(map)
    },
    onMove: (listener) => void map.on('move', listener),
  }
  map.once('load', () => {
    if (aborted.signal.aborted) return
    applyLabelLanguage(map, args.lang)
    playReveal(engine, args, layer, aborted.signal).catch((error: unknown) => {
      if (!aborted.signal.aborted) console.error('Reveal map failed', error)
    })
  })
  return () => {
    aborted.abort()
    map.remove()
    layer.remove()
  }
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
