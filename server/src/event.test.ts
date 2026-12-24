import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EventFileSchema } from '../../shared/event'
import { loadEvent } from './event'

let dir: string
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'event-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const write = (name: string, body: unknown) => writeFileSync(path.join(dir, name), JSON.stringify(body))

describe('loadEvent', () => {
  it('reads event.json before the example, and the example before the defaults', () => {
    expect(loadEvent(dir).names).toBeUndefined()
    write('event.example.json', { names: 'Alex & Sam' })
    expect(loadEvent(dir).names).toEqual({ en: 'Alex & Sam', zh: 'Alex & Sam' })
    write('event.json', { names: { en: 'Robin & Lee', zh: '罗宾和李' } })
    expect(loadEvent(dir).names).toEqual({ en: 'Robin & Lee', zh: '罗宾和李' })
  })

  it('stops with the file and the field when event.json is wrong', () => {
    write('event.json', { albums: { trip: { perPage: 9 } } })
    expect(() => loadEvent(dir)).toThrow(/event\.json is not a valid event file:\n {2}albums\.trip\.perPage/)
  })

  it('reads the committed example', () => {
    const file = path.resolve(import.meta.dirname, '../../content/event.example.json')
    const example = EventFileSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
    expect(example.names?.en).toBe('Alex & Sam')
    expect(Object.keys(example.albums)).toEqual(['01-places', '02-road-trip', '03-city-lights', '04-date-nights'])
  })
})
