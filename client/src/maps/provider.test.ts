import { describe, expect, it } from 'vitest'
import { LatLngSchema } from '../../../shared/quiz'
import { normalizeLatLng, revealPadding } from './provider'

describe('normalizeLatLng', () => {
  it('leaves in-range longitudes alone (to within floating-point noise)', () => {
    // The +180/-180 round trip can shift the last bit (103.8198 -> 103.81979999999999), a few nanometres on the ground.
    for (const lng of [0, 103.8198, -74.006, 179.999, -179.999, -180]) {
      const p = normalizeLatLng(1.35, lng)
      expect(p.lat).toBe(1.35)
      expect(p.lng).toBeCloseTo(lng, 9)
    }
  })

  it('wraps 190 to -170 and -190 to 170', () => {
    expect(normalizeLatLng(0, 190)).toEqual({ lat: 0, lng: -170 })
    expect(normalizeLatLng(0, -190)).toEqual({ lat: 0, lng: 170 })
  })

  it('wraps after several trips round the world', () => {
    expect(normalizeLatLng(0, 360 + 103.5).lng).toBeCloseTo(103.5, 9)
    expect(normalizeLatLng(0, -720 + 2.25).lng).toBeCloseTo(2.25, 9)
    expect(normalizeLatLng(0, 360).lng).toBe(0)
  })

  it('maps 180 onto -180, the same meridian (both are schema-valid)', () => {
    expect(normalizeLatLng(0, 180)).toEqual({ lat: 0, lng: -180 })
    expect(normalizeLatLng(0, 540)).toEqual({ lat: 0, lng: -180 })
  })

  it('keeps latitude unchanged', () => {
    expect(normalizeLatLng(-33.8688, 511.2093).lat).toBe(-33.8688)
  })

  it('always returns a point the quiz schema accepts', () => {
    for (let lng = -1080; lng <= 1080; lng += 7.25) {
      expect(LatLngSchema.safeParse(normalizeLatLng(45, lng)).success).toBe(true)
    }
  })
})

describe('revealPadding', () => {
  it('clears the 40 px pin above the top and the zoom buttons on the right of a phone map', () => {
    const p = revealPadding(390, 420)
    expect(p.top).toBeGreaterThanOrEqual(56)
    expect(p.right).toBeGreaterThanOrEqual(70)
  })

  it('always leaves room to fit, even on a tiny map', () => {
    for (const [w, h] of [
      [360, 160],
      [200, 120],
      [80, 60],
      [1440, 900],
    ] as const) {
      const p = revealPadding(w, h)
      expect(p.left + p.right).toBeLessThan(w)
      expect(p.top + p.bottom).toBeLessThan(h)
    }
  })
})
