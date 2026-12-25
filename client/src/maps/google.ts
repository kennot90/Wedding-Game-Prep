import type { LatLng } from '../../../shared/quiz'
import { googleLanguage, loadGoogleMaps } from './mapConfig'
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

function toLatLng(p: google.maps.LatLng | google.maps.LatLngLiteral | google.maps.LatLngAltitudeLiteral): LatLng {
  return p instanceof google.maps.LatLng ? normalizeLatLng(p.lat(), p.lng()) : normalizeLatLng(p.lat, p.lng)
}

export function googleProvider(apiKey: string, mapId: string): MapProvider {
  let sessionToken: google.maps.places.AutocompleteSessionToken | null = null

  async function createMap({ el, center, zoom, lang, onPick }: CreateMapArgs): Promise<MapView> {
    await loadGoogleMaps(apiKey, lang, 'places,marker')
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
    await loadGoogleMaps(apiKey, lang, 'places,marker')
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
