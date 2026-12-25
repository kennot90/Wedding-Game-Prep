import { afterEach, expect, it, vi } from 'vitest'

const google = { provider: 'google', apiKey: 'test-key', mapId: 'test-map' }
const osm = { provider: 'osm' }
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.resetModules()
})

it('shares one configuration request and replaces only active maps after a late key refusal', async () => {
  const { watchMaps, mapFailed } = await import('./mapConfig')
  const fetchConfig = vi.fn(async () => Response.json({ map: google }))
  vi.stubGlobal('fetch', fetchConfig)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const current = vi.fn()
  const closed = vi.fn()
  const stop = watchMaps('es', current)
  watchMaps('es', closed)()
  await vi.waitFor(() => expect(current).toHaveBeenCalledWith(google))
  mapFailed(new Error('refused'))
  mapFailed(new Error('refused again'))
  expect(current.mock.calls).toEqual([[google], [osm]])
  expect(closed).not.toHaveBeenCalled()
  expect(fetchConfig).toHaveBeenCalledTimes(1)
  stop()
})

it('uses localised OSM after switching away from the language Google loaded', async () => {
  const { loadGoogleMaps, watchMaps } = await import('./mapConfig')
  vi.stubGlobal('fetch', async () => Response.json({ map: google }))
  vi.stubGlobal('window', { setTimeout, clearTimeout })
  const script = { src: '' }
  vi.stubGlobal('document', { createElement: () => script, head: { append: () => window.__onGoogleMapsReady?.() } })
  await loadGoogleMaps(google.apiKey, 'zh', 'marker')
  expect(new URL(script.src).searchParams.get('language')).toBe('zh-CN')
  const draw = vi.fn()
  const stop = watchMaps('my', draw)
  await vi.waitFor(() => expect(draw).toHaveBeenCalledWith(osm))
  stop()
})

it('falls back on invalid configuration and retries on the next map', async () => {
  const { watchMaps } = await import('./mapConfig')
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ map: { provider: 'google' } }))
      .mockResolvedValueOnce(Response.json({ map: google })),
  )
  const show = vi.fn()
  watchMaps('es', show)
  await vi.waitFor(() => expect(show).toHaveBeenCalledWith(osm))
  const stop = watchMaps('es', show)
  await vi.waitFor(() => expect(show).toHaveBeenLastCalledWith(google))
  stop()
})
