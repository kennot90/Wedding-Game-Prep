import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadConfig } from './config'

describe('server config', () => {
  it('turns relative content and data folders into absolute ones, as sending files requires', () => {
    const config = loadConfig({ DATA_DIR: './data', CONTENT_DIR: 'content' })
    expect(config.dataDir).toBe(path.resolve('data'))
    expect(config.contentDir).toBe(path.resolve('content'))
  })
})
