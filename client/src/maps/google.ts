import type { Lang, LatLng } from '../../../shared/quiz'
import {
  normalizeLatLng,
  revealPadding,
  type CreateMapArgs,
  type MapProvider,
  type MapView,
  type PlaceSuggestion,
  type SearchArgs,
} from './provider'
import { guideLabelElement, guideLongitudes, pinElement } from './osm'

// Google Maps JavaScript API with Places (New) autocomplete. Chosen for its Chinese place search, which
// OpenStreetMap data cannot match. Google's terms require its search results to be shown on a Google map,
// so search and map always come from here together.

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
function loadGoogleMaps(apiKey: string, lang: Lang, onRefused: () => void): Promise<void> {
  loadedLang ??= lang
  loading ??= new Promise<void>((resolve, reject) => {
    window.gm_authFailure = onRefused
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
    url.searchParams.set('libraries', 'places,marker')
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

const googleLanguage = (lang: Lang) => (lang === 'zh' ? 'zh-CN' : 'en')

function toLatLng(p: google.maps.LatLng | google.maps.LatLngLiteral | google.maps.LatLngAltitudeLiteral): LatLng {
  return p instanceof google.maps.LatLng ? normalizeLatLng(p.lat(), p.lng()) : normalizeLatLng(p.lat, p.lng)
}

/** `onRefused` runs if Google turns the key down after its script has loaded; maps already drawn go grey. */
export function googleProvider(apiKey: string, mapId: string, onRefused: () => void): MapProvider {
  let sessionToken: google.maps.places.AutocompleteSessionToken | null = null

  async function createMap({ el, center, zoom, lang, onPick }: CreateMapArgs): Promise<MapView> {
    await loadGoogleMaps(apiKey, lang, onRefused)
    const map = new google.maps.Map(el, {
      center,
      zoom,
      mapId,
      disableDefaultUI: true,
      zoomControl: true,
      clickableIcons: false,
      // One finger pans the map. The page itself never scrolls, so nothing competes for the gesture.
      gestureHandling: 'greedy',
    })
    let editable = true
    const guess = new google.maps.marker.AdvancedMarkerElement({ content: pinElement('guess'), gmpDraggable: true })
    const dropped = () => {
      if (editable && guess.position) onPick(toLatLng(guess.position))
    }
    // Newer releases fire only 'gmp-dragend'; the quarterly release we load fires only the deprecated
    // 'dragend' through addListener. Listening for both covers either; a repeat just sets the same pin.
    guess.addEventListener('gmp-dragend', dropped)
    guess.addListener?.('dragend', dropped)
    map.addListener('click', (e: google.maps.MapMouseEvent) => {
      if (editable && e.latLng) onPick(toLatLng(e.latLng))
    })
    const answerMarker = new google.maps.marker.AdvancedMarkerElement({ content: pinElement('answer') })
    const line = new google.maps.Polyline({
      strokeOpacity: 0,
      icons: [
        {
          icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#c98aa0', scale: 3 },
          offset: '0',
          repeat: '14px',
        },
      ],
    })
    let revealed = ''

    let guideLines: google.maps.Polyline[] = []
    let guideLabels: { lat: number; marker: google.maps.marker.AdvancedMarkerElement }[] = []
    const placeGuideLabels = () => {
      const centre = map.getCenter()
      if (centre) for (const g of guideLabels) g.marker.position = { lat: g.lat, lng: centre.lng() }
    }
    map.addListener('idle', placeGuideLabels)

    return {
      setGuess(position) {
        guess.position = position
        guess.map = position ? map : null
      },
      setEditable(next) {
        editable = next
        guess.gmpDraggable = next
      },
      setGuides(guides) {
        for (const l of guideLines) l.setMap(null)
        for (const g of guideLabels) g.marker.map = null
        guideLines = guides.map(
          (g) =>
            new google.maps.Polyline({
              map,
              path: guideLongitudes.map((lng) => ({ lat: g.lat, lng })),
              clickable: false,
              strokeOpacity: 0,
              icons: [
                {
                  icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: '#2f6fb0', scale: 3 },
                  offset: '0',
                  repeat: '12px',
                },
              ],
            }),
        )
        guideLabels = guides.map((g) => ({
          lat: g.lat,
          marker: new google.maps.marker.AdvancedMarkerElement({ map, content: guideLabelElement(g.label), zIndex: 1 }),
        }))
        placeGuideLabels()
      },
      focus(position, z) {
        map.panTo(position)
        map.setZoom(z)
      },
      reveal({ answer, guess: g }) {
        const key = JSON.stringify([answer, g])
        if (key === revealed) return
        revealed = key
        editable = false
        guess.gmpDraggable = false
        answerMarker.position = answer
        answerMarker.map = map
        if (!g) {
          map.panTo(answer)
          return
        }
        line.setPath([g, answer])
        line.setMap(map)
        const bounds = new google.maps.LatLngBounds()
        bounds.extend(g)
        bounds.extend(answer)
        map.fitBounds(bounds, revealPadding(el.clientWidth, el.clientHeight))
      },
      destroy() {
        guess.map = null
        answerMarker.map = null
        line.setMap(null)
        for (const l of guideLines) l.setMap(null)
        for (const g of guideLabels) g.marker.map = null
        google.maps.event.clearInstanceListeners(map)
        el.replaceChildren()
      },
    }
  }

  async function search({ query, lang, near, signal }: SearchArgs): Promise<PlaceSuggestion[]> {
    await loadGoogleMaps(apiKey, lang, onRefused)
    signal.throwIfAborted()
    // One token per typing session lets Google bill the keystrokes and the final lookup as one session.
    sessionToken ??= new google.maps.places.AutocompleteSessionToken()
    const { suggestions } = await google.maps.places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
      input: query,
      sessionToken,
      language: googleLanguage(lang),
      locationBias: near,
    })
    signal.throwIfAborted()
    return suggestions.flatMap(({ placePrediction: p }) =>
      p
        ? [
            {
              id: p.placeId,
              name: p.mainText?.text ?? p.text.text,
              detail: p.secondaryText?.text ?? '',
              locate: async () => {
                // Picking a result ends the session, even if the lookup below fails.
                sessionToken = null
                const place = p.toPlace()
                await place.fetchFields({ fields: ['location'] })
                if (!place.location) throw new Error(`No location for place ${p.placeId}`)
                return toLatLng(place.location)
              },
            },
          ]
        : [],
    )
  }

  return { createMap, search }
}
