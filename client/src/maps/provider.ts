import type { Lang, LatLng } from '../../../shared/quiz'

// The game talks to maps only through this interface, so MapLibre and the search service stay out of game code.

export interface PlaceSuggestion {
  id: string
  name: string
  detail: string
  /** Google returns a place's location only after a second lookup, so every provider resolves it lazily. */
  locate: () => Promise<LatLng>
}

/** A labelled line of latitude, such as the Arctic Circle. */
export interface MapGuide {
  lat: number
  label: string
}

export interface MapView {
  setGuess(position: LatLng | null): void
  /** Replaces the labelled latitude lines. The label follows the middle of the view as the guest pans. */
  setGuides(guides: readonly MapGuide[]): void
  /** false once the answer is locked in: taps and pin drags stop moving the guess. */
  setEditable(editable: boolean): void
  focus(position: LatLng, zoom: number): void
  /** Safe to call again with the same points (each snapshot re-renders). */
  reveal(args: { answer: LatLng; guess: LatLng | null }): void
  destroy(): void
}

export interface CreateMapArgs {
  el: HTMLElement
  center: LatLng
  zoom: number
  lang: Lang
  onPick: (position: LatLng) => void
}

export interface SearchArgs {
  query: string
  lang: Lang
  near: LatLng
  signal: AbortSignal
}

export interface MapProvider {
  createMap(args: CreateMapArgs): Promise<MapView>
  search(args: SearchArgs): Promise<PlaceSuggestion[]>
}

/** Shifts a longitude by ±360 so a line drawn to `ref` takes the short way across the date line. */
export function unwrapNear(p: LatLng, ref: LatLng): LatLng {
  const offset = Math.round((ref.lng - p.lng) / 360) * 360
  return { lat: p.lat, lng: p.lng + offset }
}

/** Map libraries can return longitudes outside ±180 after panning across the date line. */
export function normalizeLatLng(lat: number, lng: number): LatLng {
  return { lat, lng: ((((lng + 180) % 360) + 360) % 360) - 180 }
}

export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}

// Pins stand 40 px above their point, and the zoom buttons take a 60 px column at the bottom right.
const REVEAL_PADDING: Padding = { top: 64, right: 76, bottom: 40, left: 48 }
/** Padding never takes more than this share of the map, or the library refuses to fit at all. */
const MAX_PADDING_SHARE = 0.6

/** Reveal framing that keeps both pins clear of the controls, scaled down on a short phone map. */
export function revealPadding(width: number, height: number): Padding {
  const p = REVEAL_PADDING
  const sx = Math.min(1, (width * MAX_PADDING_SHARE) / (p.left + p.right))
  const sy = Math.min(1, (height * MAX_PADDING_SHARE) / (p.top + p.bottom))
  return {
    top: Math.floor(p.top * sy),
    right: Math.floor(p.right * sx),
    bottom: Math.floor(p.bottom * sy),
    left: Math.floor(p.left * sx),
  }
}
