import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import express from 'express'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMPTY_PLAN, SavedPlanSchema, SeatLookupSchema, type SeatingPlan } from '../../../shared/seating'
import { addGuests, addTable, applyMove } from '../../../shared/seatingMoves'
import { createAdminAuth } from '../auth'
import { createSeatingRouter } from '.'
import { findGuests, normalizeName } from './search'

let root: string
let http: HttpServer | undefined
let base: string
let token: string
let clock = 0

/** Alex & Sam's guests: Mei Lin and 王小明 at Table 1, Priya unseated, Mei Ling at Table 2. */
function examplePlan(): SeatingPlan {
  let id = 0
  let plan = addTable(addTable(EMPTY_PLAN, 't1'), 't2', 8)
  plan = addGuests(plan, ['Mei Lin', '王小明', 'Priya Nair', 'Mei Ling Tan'], () => `g${++id}`)
  plan = { ...plan, guests: plan.guests.map((g) => (g.id === 'g1' ? { ...g, note: 'vegetarian' } : g)) }
  for (const [guestId, tableId] of [
    ['g1', 't1'],
    ['g2', 't1'],
    ['g4', 't2'],
  ] as const) {
    const moved = applyMove(plan, { kind: 'to-table', guestId, tableId })
    if (!moved.ok) throw new Error(moved.error)
    plan = moved.plan
  }
  return plan
}

async function start(seatLimit = { max: 1000, windowMs: 60_000 }) {
  root = mkdtempSync(path.join(tmpdir(), 'seating-'))
  const auth = createAdminAuth('secret')
  const login = auth.login('secret', 0)
  if (!login.ok) throw new Error('login failed')
  token = login.token
  const app = express()
  app.use(createSeatingRouter({ config: { dataDir: root }, auth, seatLimit, now: () => clock }))
  http = createServer(app)
  await new Promise<void>((resolve) => http?.listen(0, resolve))
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`
}

beforeEach(() => {
  clock = 0
})

afterEach(async () => {
  if (!http) return
  const closing = http
  http = undefined
  await new Promise((resolve) => closing.close(resolve))
  rmSync(root, { recursive: true, force: true })
})

/** Test-only: response bodies are asserted on, not trusted. */
const json = (res: Response): Promise<any> => res.json()

const get = (headers: Record<string, string> = { 'x-admin-token': token }) =>
  fetch(`${base}/api/admin/seating`, { headers })

const put = (body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/admin/seating`, {
    method: 'PUT',
    headers: { 'x-admin-token': token, 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

const seat = (q: string) => fetch(`${base}/api/seat?q=${encodeURIComponent(q)}`)

async function savedVersion(plan: SeatingPlan): Promise<string> {
  const res = await put(plan)
  expect(res.status).toBe(200)
  return SavedPlanSchema.parse(await res.json()).version
}

describe('admin endpoints', () => {
  it('need the admin token', async () => {
    await start()
    expect((await get({})).status).toBe(401)
    expect((await get({ 'x-admin-token': 'guess' })).status).toBe(401)
    expect((await put(examplePlan(), { 'x-admin-token': 'guess' })).status).toBe(401)
    expect(await json(await put(examplePlan(), { 'x-admin-token': '' }))).toEqual({
      ok: false,
      error: 'unauthorized',
    })
  })

  it('start empty, save, and persist to the data dir', async () => {
    await start()
    const empty = SavedPlanSchema.parse(await json(await get()))
    expect(empty.plan).toEqual(EMPTY_PLAN)

    const version = await savedVersion(examplePlan())
    expect(version).not.toBe(empty.version)
    const onDisk = JSON.parse(readFileSync(path.join(root, 'seating.json'), 'utf8'))
    expect(onDisk).toEqual(examplePlan())
    expect(SavedPlanSchema.parse(await json(await get()))).toEqual({ ok: true, plan: examplePlan(), version })
  })

  it('accept a save based on the current version, refuse one based on an older one', async () => {
    await start()
    const first = SavedPlanSchema.parse(await json(await get())).version
    const second = await savedVersion(examplePlan())

    const moved = applyMove(examplePlan(), { kind: 'unseat', guestId: 'g1' })
    if (!moved.ok) throw new Error(moved.error)
    const stale = await put(moved.plan, { 'if-match': first })
    expect(stale.status).toBe(409)
    expect(await json(stale)).toEqual({ ok: false, error: 'changed-elsewhere' })
    expect(SavedPlanSchema.parse(await json(await get())).plan).toEqual(examplePlan())

    const fresh = await put(moved.plan, { 'if-match': second })
    expect(fresh.status).toBe(200)
  })

  it('refuse an invalid plan with the problems, and keep the saved one', async () => {
    await start()
    await savedVersion(examplePlan())
    const doubleBooked = examplePlan()
    const [a, b] = doubleBooked.guests
    if (!a || !b) throw new Error('fixture')
    b.seat = a.seat
    const res = await put(doubleBooked)
    expect(res.status).toBe(400)
    const body = await json(res)
    expect(body.error).toBe('invalid-plan')
    expect(body.issues).toContainEqual({ path: 'guests.1.seat', message: 'Two guests in one seat' })

    expect((await put({ tables: 'nope' })).status).toBe(400)
    expect(await json(await put('{not json'))).toEqual({ ok: false, error: 'invalid' })
    expect(SavedPlanSchema.parse(await json(await get())).plan).toEqual(examplePlan())
  })

  it('report a damaged file as a server error rather than an empty plan', async () => {
    await start()
    writeFileSync(path.join(root, 'seating.json'), '{"tables": 3}')
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await get()
    quiet.mockRestore()
    expect(res.status).toBe(500)
    expect(await json(res)).toEqual({ ok: false, error: 'server' })
  })
})

describe('GET /api/seat', () => {
  it('says not-ready before any guest is added', async () => {
    await start()
    expect(await json(await seat('Mei'))).toEqual({ kind: 'not-ready' })
  })

  it('finds a guest with their table and seat, and nothing private', async () => {
    await start()
    const mixed = examplePlan()
    mixed.tables[0] = { ...mixed.tables[0], shape: 'rectangle', rotation: 43, at: { x: 37, y: 40 } }
    await savedVersion(mixed)
    const body = SeatLookupSchema.parse(await json(await seat('mei lin')))
    if (body.kind !== 'found') throw new Error(body.kind)
    expect(body.matches).toEqual([
      { name: 'Mei Lin', table: { id: 't1', name: 'Table 1' }, seat: 1 },
      { name: 'Mei Ling Tan', table: { id: 't2', name: 'Table 2' }, seat: 1 },
    ])
    const text = JSON.stringify(body)
    for (const secret of ['vegetarian', '王小明', 'Priya', '"g1"']) expect(text).not.toContain(secret)
    expect(body.room.tables.map((t) => t.name)).toEqual(['Table 1', 'Table 2'])
    expect(body.room.tables[0]).toMatchObject({ shape: 'rectangle', rotation: 43, at: { x: 37, y: 40 } })
  })

  it('finds a single Chinese character and pinyin, and says when a guest has no table yet', async () => {
    await start()
    await savedVersion(examplePlan())
    const byHanzi = SeatLookupSchema.parse(await json(await seat('明')))
    expect(byHanzi.kind === 'found' && byHanzi.matches.map((m) => m.name)).toEqual(['王小明'])
    const byPinyin = SeatLookupSchema.parse(await json(await seat('xiaoming')))
    expect(byPinyin.kind === 'found' && byPinyin.matches.map((m) => m.name)).toEqual(['王小明'])
    const unseated = SeatLookupSchema.parse(await json(await seat('Priya')))
    expect(unseated.kind === 'found' && unseated.matches).toEqual([{ name: 'Priya Nair', table: null, seat: null }])
  })

  it('refuses short and overlong queries', async () => {
    await start()
    await savedVersion(examplePlan())
    for (const q of ['', 'Me', 'M e', 'x'.repeat(61)]) {
      const res = await seat(q)
      expect(res.status).toBe(400)
      expect(await json(res)).toEqual({ ok: false, error: 'bad-query' })
    }
  })

  it('never lists more than five names: a broad query says too-many', async () => {
    await start()
    let id = 0
    const plan = addGuests(EMPTY_PLAN, ['Tan A', 'Tan B', 'Tan C', 'Tan D', 'Tan E', 'Tan F'], () => `g${++id}`)
    await savedVersion(plan)
    expect(await json(await seat('Tan'))).toEqual({ kind: 'too-many' })
    const one = SeatLookupSchema.parse(await json(await seat('Tan F')))
    expect(one.kind === 'found' && one.matches.map((m) => m.name)).toEqual(['Tan F'])
  })

  it('rate-limits each address', async () => {
    await start({ max: 2, windowMs: 60_000 })
    expect((await seat('Mei')).status).toBe(200)
    expect((await seat('Mei')).status).toBe(200)
    const limited = await seat('Mei')
    expect(limited.status).toBe(429)
    expect(await json(limited)).toEqual({ ok: false, error: 'rate-limited' })
    clock = 60_000
    expect((await seat('Mei')).status).toBe(200)
  })
})

describe('findGuests', () => {
  const guests = addGuests(
    EMPTY_PLAN,
    ['Mei Lin', '王小明', 'Wong Kai Wen', 'José Ng', 'Jia Min Lee'],
    (() => {
      let n = 0
      return () => `g${++n}`
    })(),
  ).guests
  const names = (q: string) => {
    const found = findGuests(guests, q)
    return found.kind === 'found' ? found.guests.map((g) => g.name) : found.kind
  }

  it('matches any word order, partial words and run-together words', () => {
    expect(names('lin mei')).toEqual(['Mei Lin'])
    expect(names('kai w')).toEqual(['Wong Kai Wen'])
    expect(names('jiamin')).toEqual(['Jia Min Lee'])
  })

  it('folds accents and allows one typo', () => {
    expect(names('jose')).toEqual(['José Ng'])
    expect(names('Wnog')).toEqual(['Wong Kai Wen'])
  })

  it('matches Chinese names by characters, part of the name, or pinyin', () => {
    expect(names('小明')).toEqual(['王小明'])
    expect(names('wang xiao ming')).toEqual(['王小明'])
    // A homophone picked from the keyboard's suggestions.
    expect(names('晓明')).toEqual(['王小明'])
  })

  it('finds nobody for a stranger', () => {
    expect(names('Zebedee')).toBe('none')
  })
})

it('keeps Burmese vowel marks distinct while accepting unaccented Latin names', () => {
  expect(normalizeName('မေသက်')).not.toEqual(normalizeName('မိသက်'))
  expect(normalizeName('José')).toEqual(normalizeName('Jose'))
})
