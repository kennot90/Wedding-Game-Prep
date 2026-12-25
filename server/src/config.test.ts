import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadConfig } from './config'

describe('server config', () => {
  it('turns relative content and data folders into absolute ones, as sending files requires', () => {
    const config = loadConfig({ DATA_DIR: './data', CONTENT_DIR: 'content' })
    expect(config.dataDir).toBe(path.resolve('data'))
    expect(config.contentDir).toBe(path.resolve('content'))
  })

  const production = { NODE_ENV: 'production' }
  const laptop = { ...production, LAPTOP_ONLY: '1', PUBLIC_URL: 'http://127.0.0.1:3090' }

  it('allows the sample password only for local development and laptop rehearsal', () => {
    expect(loadConfig({}).adminPassword).toBe('wedding')
    expect(loadConfig({ ...laptop, ADMIN_PASSWORD: 'wedding' }).adminPassword).toBe('wedding')
    expect(loadConfig({ ...laptop, ADMIN_PASSWORD: 'my laptop passphrase' }).adminPassword).toBe('my laptop passphrase')
    expect(() => loadConfig(production)).toThrow('ADMIN_PASSWORD')
    expect(() => loadConfig({ ...production, PUBLIC_URL: laptop.PUBLIC_URL, ADMIN_PASSWORD: 'wedding' })).toThrow(
      'ADMIN_PASSWORD',
    )
    expect(() => loadConfig({ ...laptop, PUBLIC_URL: 'https://quiz.example.org' })).toThrow('ADMIN_PASSWORD')
    expect(() => loadConfig({ ...laptop, RENDER_EXTERNAL_URL: 'https://quiz.example.org' })).toThrow('ADMIN_PASSWORD')
  })

  it.each([
    { PUBLIC_URL: 'https://quiz.example.org' },
    { PUBLIC_URL: 'http://192.168.1.15:3090' },
    { PUBLIC_URL: 'https://quiz.example.org', RENDER_EXTERNAL_URL: 'https://quiz.example.org' },
  ])('requires the same private password on $PUBLIC_URL', (host) => {
    const config = (ADMIN_PASSWORD?: string) => loadConfig({ ...production, ...host, ADMIN_PASSWORD })
    for (const invalid of [undefined, '', 'wedding', 'a'.repeat(11), '    wedding    ', 'a'.repeat(201)]) {
      expect(() => config(invalid)).toThrow('ADMIN_PASSWORD')
    }
    expect(config('twelve-chars').adminPassword).toBe('twelve-chars')
    expect(config('a'.repeat(200)).adminPassword).toHaveLength(200)
  })
})
