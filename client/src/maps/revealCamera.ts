import type { LatLng } from '../../../shared/quiz'

// Web Mercator camera maths for the big screen's reveal map, shared by the Google and MapLibre versions.
// World size at zoom z is tileSize · 2^z pixels: 256 for Google, 512 for MapLibre.

export interface Edges {
  top: number
  right: number
  bottom: number
  left: number
}

export interface Camera {
  center: LatLng
  zoom: number
}

const EARTH_CIRCUMFERENCE_M = 40_075_016.686

/** 0..1 across the world, west to east and north to south. */
function toWorld({ lat, lng }: LatLng): { x: number; y: number } {
  const s = Math.sin((Math.max(Math.min(lat, 85), -85) * Math.PI) / 180)
  return { x: (lng + 180) / 360, y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }
}

function fromWorld({ x, y }: { x: number; y: number }): LatLng {
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI
  return { lat, lng: x * 360 - 180 }
}

/**
 * The camera that fits every point inside the map minus the padding, like a map library's fitBounds.
 * Longitudes are taken as given (unwrap them first), so a fit never spans the date line the long way.
 */
export function fitCamera(
  points: LatLng[],
  size: { w: number; h: number },
  padding: Edges,
  maxZoom: number,
  tileSize: number,
): Camera {
  const world = points.map(toWorld)
  const xs = world.map((p) => p.x)
  const ys = world.map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const w = Math.max(size.w - padding.left - padding.right, 1)
  const h = Math.max(size.h - padding.top - padding.bottom, 1)
  const fitX = maxX > minX ? Math.log2(w / ((maxX - minX) * tileSize)) : Infinity
  const fitY = maxY > minY ? Math.log2(h / ((maxY - minY) * tileSize)) : Infinity
  const zoom = Math.min(fitX, fitY, maxZoom)
  // The points' centre goes to the centre of the padded area, not of the whole map.
  const scale = tileSize * 2 ** zoom
  const center = {
    x: (minX + maxX) / 2 - (padding.left - padding.right) / 2 / scale,
    y: (minY + maxY) / 2 - (padding.top - padding.bottom) / 2 / scale,
  }
  return { center: fromWorld(center), zoom }
}

/** Container pixel of a point for a camera, matching what the map library draws. */
export function project(p: LatLng, camera: Camera, size: { w: number; h: number }, tileSize: number) {
  const scale = tileSize * 2 ** camera.zoom
  const a = toWorld(p)
  const c = toWorld(camera.center)
  // The short way round: a map's centre comes back wrapped to ±180 while pins may be unwrapped.
  const dx = a.x - c.x - Math.round(a.x - c.x)
  return { x: size.w / 2 + dx * scale, y: size.h / 2 + (a.y - c.y) * scale }
}

export function metresPerPixel(camera: Camera, tileSize: number): number {
  return (EARTH_CIRCUMFERENCE_M * Math.cos((camera.center.lat * Math.PI) / 180)) / (tileSize * 2 ** camera.zoom)
}

/**
 * A point on the way from one camera to another at t (0..1, already eased). The centre moves in step
 * with the scale rather than the zoom, so zooming out keeps both views' points in sight the whole way.
 */
export function cameraBetween(from: Camera, to: Camera, t: number): Camera {
  const zoom = from.zoom + (to.zoom - from.zoom) * t
  const s0 = 2 ** -from.zoom
  const s1 = 2 ** -to.zoom
  const f = Math.abs(s1 - s0) < 1e-12 ? t : (2 ** -zoom - s0) / (s1 - s0)
  const a = toWorld(from.center)
  const b = toWorld(to.center)
  return { center: fromWorld({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }), zoom }
}

export interface ScaleBar {
  /** Bar length in pixels. */
  px: number
  label: string
}

/** The longest round distance (1, 2 or 5 × 10ⁿ metres) whose bar fits in maxPx. */
export function scaleBar(metresPerPx: number, maxPx: number): ScaleBar {
  const maxM = metresPerPx * maxPx
  const pow = 10 ** Math.floor(Math.log10(maxM))
  const metres = [5, 2, 1].map((k) => k * pow).find((m) => m <= maxM) ?? pow
  const label = metres >= 1000 ? `${(metres / 1000).toLocaleString('en')} km` : `${metres} m`
  return { px: metres / metresPerPx, label }
}
