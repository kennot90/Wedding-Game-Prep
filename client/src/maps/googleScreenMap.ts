import type { LatLng } from '../../../shared/quiz'
import { cameraBetween, fitCamera, metresPerPixel, project, type Camera } from './revealCamera'
import { MAX_ZOOM_256, playReveal, type RevealEngine, type RevealMapArgs } from './revealOverlay'

// The projector's reveal map on Google Maps. The screen never uses the guest map provider (google.ts),
// so it loads the script itself, with only the marker library. Any failure (script error, timeout,
// or Google refusing the key after loading) calls `onFail`, and the screen redraws on OpenStreetMap.
// A failure is remembered for the rest of the session, so later rounds go straight to the fallback.

const CALLBACK = '__onGoogleScreenMapReady'
const TILE_SIZE = 256
const LOAD_TIMEOUT_MS = 8000
const DRAWN_WAIT_MS = 2500

declare global {
  interface Window {
    [CALLBACK]?: () => void
    /** Google calls this when it refuses the key (wrong website, billing, API off), after loading fine. */
    gm_authFailure?: () => void
  }
}

let loading: Promise<void> | null = null
let failed = false
const refusalListeners = new Set<() => void>()

/** False once Google has failed on this page; the screen then uses OpenStreetMap until a reload. */
export const googleUsable = () => !failed

function loadGoogle(apiKey: string): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => {
    window.gm_authFailure = () => {
      failed = true
      for (const listener of refusalListeners) listener()
    }
    const script = document.createElement('script')
    const timer = window.setTimeout(() => fail(new Error('Google Maps took too long to load')), LOAD_TIMEOUT_MS)
    const fail = (error: Error) => {
      window.clearTimeout(timer)
      script.remove()
      reject(error)
    }
    window[CALLBACK] = () => {
      window.clearTimeout(timer)
      resolve()
    }
    const url = new URL('https://maps.googleapis.com/maps/api/js')
    url.searchParams.set('key', apiKey)
    url.searchParams.set('v', 'quarterly')
    url.searchParams.set('libraries', 'marker')
    url.searchParams.set('language', 'en')
    url.searchParams.set('loading', 'async')
    url.searchParams.set('callback', CALLBACK)
    script.src = url.toString()
    script.async = true
    script.onerror = () => fail(new Error('Google Maps script failed to load'))
    document.head.append(script)
  })
  return loading
}

/** Draws the reveal into `host`. Returns a destroy function; `onFail` runs at most once. */
export function createGoogleRevealMap(
  host: HTMLElement,
  args: RevealMapArgs,
  key: { apiKey: string; mapId: string },
  onFail: (error: unknown) => void,
): () => void {
  const layer = document.createElement('div')
  layer.className = 'scr-reveal-engine'
  const container = document.createElement('div')
  container.className = 'scr-reveal-engine__map'
  layer.append(container)
  host.append(layer)
  const aborted = new AbortController()
  const fail = (error: unknown) => {
    failed = true
    if (aborted.signal.aborted) return
    aborted.abort()
    onFail(error)
  }
  const refused = () => fail(new Error('Google refused the key'))
  refusalListeners.add(refused)
  const markers: google.maps.marker.AdvancedMarkerElement[] = []

  const run = async () => {
    await loadGoogle(key.apiKey)
    if (failed) throw new Error('Google refused the key')
    aborted.signal.throwIfAborted()
    const map = new google.maps.Map(container, {
      mapId: key.mapId,
      center: args.answer,
      zoom: 12,
      disableDefaultUI: true,
      gestureHandling: 'none',
      keyboardShortcuts: false,
      clickableIcons: false,
      // Vector maps draw fractional zooms, so the ease out is smooth rather than stepping level by level.
      renderingType: google.maps.RenderingType.VECTOR,
      isFractionalZoomEnabled: true,
    })
    await playReveal(googleEngine(map, container, markers, aborted.signal), args, layer, aborted.signal)
  }
  run().catch((error: unknown) => {
    if (!aborted.signal.aborted) fail(error)
  })

  return () => {
    aborted.abort()
    refusalListeners.delete(refused)
    for (const marker of markers) marker.map = null
    layer.remove()
  }
}

function googleEngine(
  map: google.maps.Map,
  container: HTMLElement,
  markers: google.maps.marker.AdvancedMarkerElement[],
  signal: AbortSignal,
): RevealEngine {
  const listeners: (() => void)[] = []
  const moved = () => listeners.forEach((l) => l())
  map.addListener('bounds_changed', moved)
  const size = () => ({ w: container.clientWidth, h: container.clientHeight })
  // Read back from the map rather than trusting what was asked for: a raster map rounds the zoom.
  const camera = (): Camera => {
    const c = map.getCenter()
    return { center: c ? { lat: c.lat(), lng: c.lng() } : { lat: 0, lng: 0 }, zoom: map.getZoom() ?? 0 }
  }
  const smooth = () => map.getRenderingType() === google.maps.RenderingType.VECTOR

  return {
    size,
    project: (p: LatLng) => project(p, camera(), size(), TILE_SIZE),
    metresPerPixel: () => metresPerPixel(camera(), TILE_SIZE),
    fit(points, padding, ms) {
      const target = fitCamera(points, size(), padding, MAX_ZOOM_256, TILE_SIZE)
      // A raster map can only show whole zoom levels; round out so every point still fits.
      if (!smooth()) target.zoom = Math.floor(target.zoom)
      if (ms === 0 || !smooth()) {
        map.moveCamera(target)
        moved()
        return Promise.resolve()
      }
      const from = camera()
      return new Promise<void>((resolve) => {
        const start = performance.now()
        const step = (now: number) => {
          if (signal.aborted) return resolve()
          const t = Math.min((now - start) / ms, 1)
          map.moveCamera(cameraBetween(from, target, easeInOut(t)))
          moved()
          if (t < 1) requestAnimationFrame(step)
          else resolve()
        }
        requestAnimationFrame(step)
      })
    },
    drawn: () =>
      new Promise<void>((resolve) => {
        google.maps.event.addListenerOnce(map, 'tilesloaded', () => resolve())
        window.setTimeout(resolve, DRAWN_WAIT_MS)
      }),
    addMarker(el, at, anchor, z) {
      // MapLibre makes its markers absolutely positioned; Google does not, and the answer card is placed
      // relative to its marker.
      el.style.position = 'relative'
      let content = el
      if (anchor === 'center') {
        // Google stands a marker's content on its point; shift it down half its height to centre it.
        content = document.createElement('div')
        content.className = 'scr-gm-centre'
        content.append(el)
      }
      markers.push(new google.maps.marker.AdvancedMarkerElement({ map, position: at, content, zIndex: z }))
    },
    onMove: (listener) => void listeners.push(listener),
  }
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
