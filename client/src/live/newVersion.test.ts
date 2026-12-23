import { describe, expect, it } from 'vitest'
import { bundleIn, shouldReload } from './newVersion'

describe('bundleIn', () => {
  it('finds the built main script, whatever attributes come first', () => {
    const html = '<head><script type="module" crossorigin src="/assets/index-BpwUQF70.js"></script></head>'
    expect(bundleIn(html)).toBe('/assets/index-BpwUQF70.js')
  })

  it('is null in development, where the page loads source files', () => {
    expect(bundleIn('<script type="module" src="/src/main.tsx"></script>')).toBeNull()
  })
})

describe('shouldReload', () => {
  it('reloads once for each newer bundle, never twice for the same one', () => {
    expect(shouldReload('/assets/index-B.js', null)).toBe(true)
    expect(shouldReload('/assets/index-B.js', '/assets/index-B.js')).toBe(false)
    expect(shouldReload('/assets/index-C.js', '/assets/index-B.js')).toBe(true)
  })
})
