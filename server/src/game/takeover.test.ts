import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { io as connect, type Socket } from 'socket.io-client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import {
  JoinKeySchema,
  type AdminCommand,
  type AdminSnapshot,
  type ClientToServerEvents,
  type PlayerSnapshot,
  type RoomCode,
  type ScreenSnapshot,
  type ServerToClientEvents,
} from '../../../shared/protocol'
import { loadConfig } from '../config'
import { sampleQuiz } from '../sampleQuiz'
import { serve, until } from './testServer'

// One guest, two connections: a second tab with the same token, or a first join retried after its ack was lost.

type Client = Socket<ServerToClientEvents, ClientToServerEvents>

let directory = ''
let server: Awaited<ReturnType<typeof serve>>
let room: RoomCode
let password = ''
const clients: Client[] = []
const latest = new Map<Client, PlayerSnapshot>()

beforeEach(async () => {
  directory = mkdtempSync(path.join(tmpdir(), 'wedding-takeover-'))
  const config = loadConfig({ DATA_DIR: path.join(directory, 'data'), CONTENT_DIR: path.join(directory, 'content') })
  mkdirSync(config.contentDir, { recursive: true })
  writeFileSync(path.join(config.contentDir, 'quiz.json'), JSON.stringify(sampleQuiz))
  room = config.roomCode
  password = config.adminPassword
  server = await serve(config)
})

afterEach(async () => {
  for (const c of clients.splice(0)) c.close()
  await server.close()
  rmSync(directory, { recursive: true, force: true })
})

function client(): Client {
  const socket: Client = connect(server.url, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    ackTimeout: 3000,
  })
  socket.on('player:snapshot', (s) => latest.set(socket, s))
  clients.push(socket)
  return socket
}

const KEY = JoinKeySchema.parse('a'.repeat(32))

it('hands the guest to the newer tab and tells the older one, which then stays quiet', async () => {
  const older = client()
  const first = await older.emitWithAck('player:join', { room, name: 'XY', lang: 'en', joinKey: KEY })
  if (!first.ok) throw new Error(first.error)
  const reasons: string[] = []
  older.on('disconnect', (reason) => reasons.push(reason))

  const newer = client()
  const second = await newer.emitWithAck('player:join', { room, name: 'XY', lang: 'en', token: first.token })
  expect(second).toEqual({ ok: true, token: first.token, playerId: first.playerId })
  expect(await until(() => reasons[0])).toBe('io server disconnect')

  // The older tab's disconnect did not mark the guest offline: one guest, online, played by the newer tab.
  const screen = client()
  let shown: ScreenSnapshot | undefined
  screen.on('screen:snapshot', (s) => (shown = s))
  await screen.emitWithAck('screen:watch', { room })
  expect(await until(() => shown)).toMatchObject({ players: 1, connected: 1 })
  expect((await until(() => latest.get(newer))).me.name).toBe('XY')
})

it('gives a first join retried after a lost ack the same guest back, not a second "XY (2)"', async () => {
  const lost = client()
  const first = await lost.emitWithAck('player:join', { room, name: 'XY', lang: 'en', joinKey: KEY })
  if (!first.ok) throw new Error(first.error)
  lost.close()

  const retry = client()
  expect(await retry.emitWithAck('player:join', { room, name: 'XY', lang: 'en', joinKey: KEY })).toEqual({
    ok: true,
    token: first.token,
    playerId: first.playerId,
  })
  const me = await until(() => latest.get(retry))
  expect(me.me.name).toBe('XY')
  expect(me.stage).toMatchObject({ name: 'lobby', playerCount: 1 })

  // Another guest with the same name (a different phone, so a different key) still joins as a separate guest.
  const other = client()
  const third = await other.emitWithAck('player:join', {
    room,
    name: 'XY',
    lang: 'en',
    joinKey: JoinKeySchema.parse('b'.repeat(32)),
  })
  expect(third.ok && third.playerId !== first.playerId).toBe(true)
  expect((await until(() => latest.get(other))).me.name).toBe('XY (2)')
})

async function host() {
  const admin = client()
  const login = await admin.emitWithAck('admin:auth', { password })
  if (!login.ok) throw new Error(login.error)
  let shown: AdminSnapshot | undefined
  admin.on('admin:snapshot', (s) => (shown = s))
  await admin.emitWithAck('admin:watch', { token: login.token })
  return {
    command: (command: AdminCommand) => admin.emitWithAck('admin:command', { token: login.token, command }),
    /** The roster once the debounced broadcast has caught up with `ready`. */
    roster: (ready: (rows: AdminSnapshot['roster']) => boolean) =>
      until(() => (shown && ready(shown.roster) ? shown.roster : undefined)),
  }
}

const PIN = { kind: 'map', guess: { lat: 1.29, lng: 103.85 } } as const

it('finds the guest by their join key even after a server restart, so a lost ack never makes "XY (2)"', async () => {
  const lost = client()
  const first = await lost.emitWithAck('player:join', { room, name: 'XY', lang: 'en', joinKey: KEY })
  if (!first.ok) throw new Error(first.error)
  lost.close()
  // The game is saved, then the server restarts (a deploy) before the phone retries its first join.
  const saved = path.join(directory, 'data', 'game-state.json')
  await until(() => (existsSync(saved) && readFileSync(saved, 'utf8').includes('"XY"') ? true : undefined))
  await server.close()
  server = await serve(
    loadConfig({ DATA_DIR: path.join(directory, 'data'), CONTENT_DIR: path.join(directory, 'content') }),
  )

  const retry = client()
  expect(await retry.emitWithAck('player:join', { room, name: 'XY', lang: 'en', joinKey: KEY })).toEqual({
    ok: true,
    token: first.token,
    playerId: first.playerId,
  })
  const me = await until(() => latest.get(retry))
  expect(me.me.name).toBe('XY')
  expect(me.stage).toMatchObject({ name: 'lobby', playerCount: 1 })
})

it("a background tab that reconnected but has not presented its token cannot touch the guest's pin", async () => {
  const admin = await host()
  const older = client()
  const first = await older.emitWithAck('player:join', { room, name: 'XY', lang: 'en', joinKey: KEY })
  if (!first.ok) throw new Error(first.error)
  expect(await admin.command({ type: 'start' })).toEqual({ ok: true })
  older.emit('player:draft', { questionId: 'practice-merlion', answer: PIN })
  await until(() => {
    const stage = latest.get(older)?.stage
    return stage?.name === 'question' && stage.mine ? true : undefined
  })

  const newer = client()
  await newer.emitWithAck('player:join', { room, name: 'XY', lang: 'en', token: first.token })
  // The new tab is handed the pin the old one placed, unlocked.
  const handed = await until(() => {
    const stage = latest.get(newer)?.stage
    return stage?.name === 'question' && stage.mine ? stage.mine : undefined
  })
  expect(handed).toEqual({ answer: PIN, locked: false })

  // The old tab's socket comes back (the phone woke it in the background) and sends what it still holds.
  await until(() => (older.disconnected ? true : undefined))
  older.connect()
  await until(() => (older.connected ? true : undefined))
  const stale = { questionId: 'practice-merlion', answer: { kind: 'map', guess: { lat: 1.4, lng: 103.7 } } } as const
  older.emit('player:draft', stale)
  expect(await older.emitWithAck('player:submit', stale)).toEqual({ ok: false, error: 'not-joined' })
  // A draft that landed would reach the new tab within one broadcast (200 ms).
  await new Promise((resolve) => setTimeout(resolve, 400))
  expect(latest.get(newer)?.stage).toMatchObject({ name: 'question', mine: { answer: PIN, locked: false } })

  const roster = await admin.roster((rows) => rows.length === 1 && rows[0].connected)
  expect(roster).toMatchObject([{ name: 'XY', connected: true, answeredCurrent: false }])
  expect(await newer.emitWithAck('player:submit', { questionId: 'practice-merlion', answer: PIN })).toEqual({
    ok: true,
  })
})

it("after a reset, the new game's token moves the guest between tabs and the old token is refused", async () => {
  const admin = await host()
  const a = client()
  const first = await a.emitWithAck('player:join', { room, name: 'XY', lang: 'en', joinKey: KEY })
  if (!first.ok) throw new Error(first.error)
  expect(await admin.command({ type: 'reset' })).toEqual({ ok: true })

  const b = client()
  expect(await b.emitWithAck('player:join', { room, name: 'XY', lang: 'en', token: first.token })).toEqual({
    ok: false,
    error: 'new-game',
  })
  const again = await b.emitWithAck('player:join', {
    room,
    name: 'XY',
    lang: 'en',
    joinKey: JoinKeySchema.parse('c'.repeat(32)),
  })
  if (!again.ok) throw new Error(again.error)

  // The other tab, shown, plays with what the phone stored: the same guest, not a second "XY (2)".
  const shown = client()
  expect(await shown.emitWithAck('player:join', { room, name: 'XY', lang: 'en', token: again.token })).toEqual({
    ok: true,
    token: again.token,
    playerId: again.playerId,
  })
  await until(() => (b.disconnected ? true : undefined))
  const roster = await admin.roster((rows) => rows.length > 0)
  expect(roster).toMatchObject([{ name: 'XY', connected: true }])
  expect(roster).toHaveLength(1)
})
