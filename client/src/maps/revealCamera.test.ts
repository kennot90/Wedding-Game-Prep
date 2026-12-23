import { describe, expect, it } from 'vitest'
import { distanceKm } from '../../../shared/scoring'
import { cameraBetween, fitCamera, metresPerPixel, project, scaleBar } from './revealCamera'

const size = { w: 1920, h: 1080 }
const none = { top: 0, right: 0, bottom: 0, left: 0 }
const batur = { lat: -8.2394, lng: 115.378 }

describe('fitCamera', () => {
  it('fits the points edge to edge inside the padding', () => {
    const points = [batur, { lat: -8.6, lng: 115.1 }, { lat: -8.1, lng: 115.7 }]
    const padding = { top: 200, right: 700, bottom: 60, left: 60 }
    const camera = fitCamera(points, size, padding, 18, 256)
    const px = points.map((p) => project(p, camera, size, 256))
    const xs = px.map((p) => p.x)
    const ys = px.map((p) => p.y)
    // One axis touches its padding on both sides, the other sits inside it.
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(padding.left - 0.5)
    expect(Math.max(...xs)).toBeLessThanOrEqual(size.w - padding.right + 0.5)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(padding.top - 0.5)
    expect(Math.max(...ys)).toBeLessThanOrEqual(size.h - padding.bottom + 0.5)
    const touchesX =
      Math.abs(Math.min(...xs) - padding.left) < 0.5 && Math.abs(Math.max(...xs) - (size.w - padding.right)) < 0.5
    const touchesY =
      Math.abs(Math.min(...ys) - padding.top) < 0.5 && Math.abs(Math.max(...ys) - (size.h - padding.bottom)) < 0.5
    expect(touchesX || touchesY).toBe(true)
  })

  it('stops at the zoom limit for a single point, centred in the padded area', () => {
    const camera = fitCamera([batur], size, { ...none, top: 100 }, 14, 256)
    expect(camera.zoom).toBe(14)
    const p = project(batur, camera, size, 256)
    expect(p.x).toBeCloseTo(960)
    expect(p.y).toBeCloseTo(590)
  })

  it('gives MapLibre (512 px tiles) one zoom level less than Google for the same view', () => {
    const points = [batur, { lat: -8.6, lng: 115.1 }]
    expect(fitCamera(points, size, none, 20, 512).zoom).toBeCloseTo(fitCamera(points, size, none, 20, 256).zoom - 1)
  })
})

describe('metresPerPixel', () => {
  it('matches the distance between two projected points, to within the spherical-earth error', () => {
    const camera = { center: batur, zoom: 11 }
    const east = { lat: batur.lat, lng: batur.lng + 0.1 }
    const px = project(east, camera, size, 256).x - project(batur, camera, size, 256).x
    expect((metresPerPixel(camera, 256) * px) / (distanceKm(batur, east) * 1000)).toBeCloseTo(1, 2)
  })
})

describe('cameraBetween', () => {
  it('starts and ends on the two cameras', () => {
    const a = { center: batur, zoom: 13 }
    const b = { center: { lat: -8.4, lng: 115.2 }, zoom: 9 }
    expect(cameraBetween(a, b, 0).zoom).toBe(13)
    expect(cameraBetween(a, b, 0).center.lat).toBeCloseTo(batur.lat)
    expect(cameraBetween(a, b, 1).center.lng).toBeCloseTo(115.2)
    expect(cameraBetween(a, b, 1).zoom).toBe(9)
  })
  it('keeps the close view in sight while zooming out', () => {
    const a = { center: batur, zoom: 13 }
    const b = { center: { lat: -8.4, lng: 115.2 }, zoom: 9 }
    for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const p = project(batur, cameraBetween(a, b, t), size, 256)
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(size.w)
      expect(p.y).toBeGreaterThan(0)
      expect(p.y).toBeLessThan(size.h)
    }
  })
})

describe('scaleBar', () => {
  it('picks the longest round distance that fits', () => {
    expect(scaleBar(10, 300)).toEqual({ px: 200, label: '2 km' })
    expect(scaleBar(10, 600)).toEqual({ px: 500, label: '5 km' })
    expect(scaleBar(1, 300)).toEqual({ px: 200, label: '200 m' })
    expect(scaleBar(400, 300)).toEqual({ px: 250, label: '100 km' })
    expect(scaleBar(5000, 300).label).toBe('1,000 km')
  })
})
