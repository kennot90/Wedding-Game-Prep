import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { io as connect, type Socket } from 'socket.io-client'
import { expect, it } from 'vitest'
import {
  AdminTokenSchema,
  stageKey,
  type AdminCommand,
  type AdminSnapshot,
  type ClientToServerEvents,
  type PlayerSnapshot,
  type ScreenSnapshot,
  type ServerToClientEvents,
} from '../../../shared/protocol'
import { loadConfig } from '../config'
import { sampleQuiz } from '../sampleQuiz'
import { serve, until } from './testServer'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

it('runs a whole game by itself over sockets: photo break, pause, and a manual Next that never double-skips', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'wedding-autorun-'))
  const config = loadConfig({ DATA_DIR: path.join(directory, 'data'), CONTENT_DIR: path.join(directory, 'content') })
  // One practice round and three scored rounds. Long timers, so each question ends only when both guests lock in.
  const quiz = { ...sampleQuiz, questions: sampleQuiz.questions.slice(0, 4).map((q) => ({ ...q, timeLimitSec: 60 })) }
  mkdirSync(config.contentDir, { recursive: true })
  writeFileSync(path.join(config.contentDir, 'quiz.json'), JSON.stringify(quiz))
  const { url, close } = await serve(config)
  const clients: Socket<ServerToClientEvents, ClientToServerEvents>[] = []
  const keys: string[] = []
  const phoneStages = new Set<string>()
  let screen: ScreenSnapshot | undefined
  let admin: AdminSnapshot | undefined
  let adminDuringBreak: AdminSnapshot | undefined
  function client() {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = connect(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      ackTimeout: 3000,
    })
    clients.push(socket)
    return socket
  }
  /** A guest who answers every question the moment it opens. */
  function guest(name: string) {
    const socket = client()
    const answered = new Set<string>()
    socket.on('player:snapshot', (s: PlayerSnapshot) => {
      phoneStages.add(s.stage.name)
      if (s.stage.name !== 'question' || answered.has(s.stage.question.id)) return
      const q = quiz.questions[s.stage.index]
      answered.add(q.id)
      socket.emit(
        'player:submit',
        {
          questionId: q.id,
          answer: q.kind === 'map' ? { kind: 'map', guess: q.answer } : { kind: 'choice', choice: q.correctIndex },
        },
        () => {},
      )
    })
    return socket.emitWithAck('player:join', { room: config.roomCode, name, lang: 'en' })
  }
  const at = (key: string) =>
    until(() => (screen && stageKey(screen.stage) === key ? screen : undefined)).catch((error: unknown) => {
      throw new Error(`Waited for ${key}; the screen went ${keys.join(' → ')}`, { cause: error })
    })
  try {
    const big = client()
    big.on('screen:snapshot', (s) => {
      screen = s
      const key = stageKey(s.stage)
      if (keys.at(-1) !== key) keys.push(key)
    })
    const host = client()
    host.on('admin:snapshot', (s) => {
      admin = s
      if (s.stage.name === 'break') adminDuringBreak ??= s
    })
    expect(await guest('Ann')).toMatchObject({ ok: true })
    expect(await guest('Ben')).toMatchObject({ ok: true })
    expect(await big.emitWithAck('screen:watch', { room: config.roomCode })).toEqual({ ok: true })
    const login = await host.emitWithAck('admin:auth', { password: config.adminPassword })
    const token = AdminTokenSchema.parse('token' in login ? login.token : null)
    expect(await host.emitWithAck('admin:watch', { token })).toEqual({ ok: true })
    const send = (command: AdminCommand) => host.emitWithAck('admin:command', { token, command })
    expect(await until(() => admin?.auto)).toMatchObject({
      on: true,
      revealSec: 10,
      mapRevealSec: 30,
      breakAfter: [3, 7],
    })
    expect(
      await send({
        type: 'set-auto',
        auto: { revealSec: 2, mapRevealSec: 2, leaderboardSec: 2, podiumStepSec: 1, breakSec: 1, breakAfter: [1] },
      }),
    ).toEqual({ ok: true })
    expect(await send({ type: 'set-auto', auto: { revealSec: 0 } })).toEqual({ ok: false, error: 'invalid' })

    // The only tap the host makes.
    expect(await send({ type: 'start' })).toEqual({ ok: true })

    // Pause holds the practice leaderboard as long as the emcee needs; resume carries on.
    await at('leaderboard:0')
    expect(await send({ type: 'pause' })).toEqual({ ok: true })
    await until(() => (admin?.autoStep?.kind === 'paused' ? admin : undefined))
    await wait(2500)
    expect(stageKey(screen?.stage ?? { name: 'none' })).toBe('leaderboard:0')
    expect(await send({ type: 'resume' })).toEqual({ ok: true })

    // A manual Next during the reveal's wait moves on at once. Its stage is then stale for a second tap
    // and for the automatic step that was planned, so the leaderboard is never skipped.
    await at('reveal:1')
    const boardAt = Date.now()
    expect(await send({ type: 'next', from: 'reveal:1' })).toEqual({ ok: true })
    await at('leaderboard:1')
    expect(await send({ type: 'next', from: 'reveal:1' })).toEqual({ ok: false, error: 'stale' })
    await at('break:1')
    // The leaderboard got its full wait from the manual Next.
    expect(Date.now() - boardAt).toBeGreaterThanOrEqual(1800)
    expect(screen?.stage).toMatchObject({ name: 'break', index: 1, nth: 0 })

    // Each wait is short; `at` gives up after 8 s, so follow the game stage by stage.
    for (const key of ['question:2', 'reveal:2', 'question:3', 'reveal:3', 'podium:0', 'podium:5']) await at(key)
    expect(keys).toEqual([
      'lobby:',
      'question:0',
      'reveal:0',
      'leaderboard:0',
      'question:1',
      'reveal:1',
      'leaderboard:1',
      'break:1',
      'question:2',
      'reveal:2',
      'leaderboard:2',
      'question:3',
      'reveal:3',
      'podium:0',
      'podium:1',
      'podium:2',
      'podium:3',
      'podium:4',
      'podium:5',
    ])
    expect(phoneStages).toEqual(new Set(['lobby', 'question', 'reveal', 'leaderboard', 'break', 'podium']))
    expect(adminDuringBreak?.autoStep).toMatchObject({ kind: 'running' })
    expect(admin?.autoStep).toBeNull()
  } finally {
    clients.forEach((socket) => socket.disconnect())
    await close()
    rmSync(directory, { recursive: true, force: true })
  }
}, 60_000)
