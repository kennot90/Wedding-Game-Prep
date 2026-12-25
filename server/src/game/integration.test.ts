import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { io as connect, type Socket } from 'socket.io-client'
import { expect, it } from 'vitest'
import { z } from 'zod'
import {
  AdminTokenSchema,
  PlayerTokenSchema,
  PRIZE_PLACES,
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
import { ALL_IN_BEAT_MS } from './answers'
import { serve, until } from './testServer'

it('plays the sample quiz with real sockets, reconnect, draft-only guest, role isolation and private media', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'wedding-game-'))
  const config = loadConfig({ DATA_DIR: path.join(directory, 'data'), CONTENT_DIR: path.join(directory, 'content') })
  mkdirSync(path.join(config.contentDir, 'media'), { recursive: true })
  // Same complete sample quiz, with short timers for the real network timeout test.
  const quiz = {
    ...sampleQuiz,
    questions: sampleQuiz.questions.map((q, i) => ({
      ...q,
      timeLimitSec: 5,
      media: { type: 'image', src: `/media/quiz/clue-${i}.jpg` },
    })),
  }
  writeFileSync(path.join(config.contentDir, 'quiz.json'), JSON.stringify(quiz))
  for (let i = 0; i < quiz.questions.length; i++)
    writeFileSync(path.join(config.contentDir, 'media', `clue-${i}.jpg`), `clue-${i}`)
  const { url, close } = await serve(config)
  const clients: Socket<ServerToClientEvents, ClientToServerEvents>[] = []
  const payloads: string[] = []
  const snapshots = new Map<Socket, PlayerSnapshot>()
  let screenState: ScreenSnapshot | undefined
  function client() {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = connect(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      ackTimeout: 3000,
    })
    clients.push(socket)
    socket.on('player:snapshot', (snapshot) => {
      snapshots.set(socket, snapshot)
      payloads.push(JSON.stringify(snapshot))
    })
    socket.on('screen:snapshot', (snapshot) => {
      screenState = snapshot
      payloads.push(JSON.stringify(snapshot))
    })
    return socket
  }
  try {
    let first = client()
    const draftOnly = client(),
      wrong = client(),
      screen = client(),
      admin = client()
    const firstJoin = await first.emitWithAck('player:join', { room: config.roomCode, name: 'Winner', lang: 'en' })
    const token = PlayerTokenSchema.parse('token' in firstJoin ? firstJoin.token : null)
    expect(
      await draftOnly.emitWithAck('player:join', { room: config.roomCode, name: 'Draft', lang: 'en' }),
    ).toMatchObject({ ok: true })
    expect(await wrong.emitWithAck('player:join', { room: config.roomCode, name: 'Wrong', lang: 'zh' })).toMatchObject({
      ok: true,
    })
    expect(await screen.emitWithAck('screen:watch', { room: config.roomCode })).toEqual({ ok: true })
    const login = await admin.emitWithAck('admin:auth', { password: config.adminPassword })
    const adminToken = AdminTokenSchema.parse('token' in login ? login.token : null)
    expect(await admin.emitWithAck('admin:watch', { token: adminToken })).toEqual({ ok: true })
    const host = async (command: AdminCommand) =>
      expect(await admin.emitWithAck('admin:command', { token: adminToken, command })).toEqual({ ok: true })
    const hostNext = () => {
      if (!screenState) throw new Error('no screen snapshot yet')
      return host({ type: 'next', from: stageKey(screenState.stage) })
    }
    // This game is driven by hand: no automatic steps, no photo breaks.
    await host({ type: 'set-auto', auto: { on: false, breakAfter: [] } })
    expect((await fetch(`${url}/media/quiz/clue-0.jpg`)).status).toBe(404)
    expect((await fetch(`${url}/media/quiz/clue-4.jpg`, { headers: { 'x-admin-token': adminToken } })).status).toBe(200)
    expect(
      await first.emitWithAck('admin:command', {
        token: AdminTokenSchema.parse('invalid-token-12345'),
        command: { type: 'start' },
      }),
    ).toMatchObject({ ok: false })
    // Malformed input is sent over the wire, rather than bypassing the socket boundary.
    // With ackTimeout set, Socket.IO calls back with (timeoutError, response).
    const invalid = await new Promise<unknown>((resolve) =>
      first.emit('player:join', JSON.parse('{"room":9}'), ((_timeout: unknown, response: unknown) =>
        resolve(response)) as never),
    )
    expect(invalid).toEqual({ ok: false, error: 'invalid' })
    await host({ type: 'start' })
    let previousScore = 0
    for (let index = 0; index < quiz.questions.length; index++) {
      const q = quiz.questions[index]
      await until(() =>
        screenState?.stage.name === 'question' && screenState.stage.index === index ? screenState : undefined,
      )
      expect((await fetch(`${url}/media/quiz/clue-${index}.jpg`)).headers.get('cache-control')).toBe(
        'private, max-age=3600',
      )
      // These test files are not real photos, so the phone copy fails and the guest still gets the clue.
      expect(await (await fetch(`${url}/media/quiz/clue-${index}.jpg?size=phone`)).text()).toBe(`clue-${index}`)
      if (index + 1 < quiz.questions.length) {
        expect((await fetch(`${url}/media/quiz/clue-${index + 1}.jpg`)).status).toBe(404)
        expect((await fetch(`${url}/media/quiz/clue-${index + 1}.jpg?size=phone`)).status).toBe(404)
      }
      const answer =
        q.kind === 'map'
          ? { kind: 'map' as const, guess: q.answer }
          : { kind: 'choice' as const, choice: q.correctIndex }
      first.emit('player:draft', { questionId: q.id, answer })
      draftOnly.emit('player:draft', { questionId: q.id, answer })
      if (index === 1) {
        await until(() => {
          const s = snapshots.get(first)
          return s?.stage.name === 'question' && s.stage.mine ? s : undefined
        })
        first.disconnect()
        first = client()
        expect(
          await first.emitWithAck('player:join', { room: config.roomCode, name: 'Renamed', lang: 'zh', token }),
        ).toMatchObject({ ok: true, token })
        const restored = await until(() => {
          const s = snapshots.get(first)
          return s?.stage.name === 'question' && s.stage.mine ? s : undefined
        })
        expect(restored.me.score).toBe(previousScore)
        expect(restored.me.name).toBe('Winner')
        expect(restored.stage).toMatchObject({ mine: { answer, locked: false } })
      }
      expect(await first.emitWithAck('player:submit', { questionId: q.id, answer })).toEqual({ ok: true })
      const badAnswer =
        q.kind === 'map'
          ? { kind: 'map' as const, guess: { lat: -60, lng: -130 } }
          : { kind: 'choice' as const, choice: (q.correctIndex + 1) % q.options.length }
      expect(await wrong.emitWithAck('player:submit', { questionId: q.id, answer: badAnswer })).toEqual({ ok: true })
      await until(() => {
        const s = snapshots.get(draftOnly)
        return s?.stage.name === 'question' && s.stage.index === index && s.stage.mine ? s : undefined
      })
      if (index !== 0) await hostNext()
      await until(() =>
        screenState?.stage.name === 'reveal' && screenState.stage.index === index ? screenState : undefined,
      )
      const result = await until(() => {
        const s = snapshots.get(first)
        return s?.stage.name === 'reveal' && s.stage.index === index ? s : undefined
      })
      previousScore = result.me.score
      const drafted = await until(() => {
        const s = snapshots.get(draftOnly)
        return s?.stage.name === 'reveal' && s.stage.index === index ? s : undefined
      })
      expect(drafted.stage).toMatchObject({ result: { points: q.maxPoints * 0.5, answerMs: 5000 } })
      if (screenState?.stage.name === 'reveal') {
        if (q.kind === 'map') expect(screenState.stage.pins.map((p) => p.name).slice(0, 2)).toEqual(['Winner', 'Draft'])
        else expect(screenState.stage.choiceCounts[q.correctIndex]).toBe(2)
      }
      await hostNext()
      // After the last question the answer leads straight to the podium.
      if (index + 1 < quiz.questions.length) {
        await until(() => (screenState?.stage.name === 'leaderboard' ? screenState : undefined))
        await hostNext()
      }
    }
    // Three guests, five prizes: 5th and 4th step past empty, then 3rd, 2nd and 1st.
    for (let revealed = 0; revealed <= PRIZE_PLACES; revealed++) {
      if (revealed > 0) await hostNext()
      const projector = await until(() =>
        screenState?.stage.name === 'podium' && screenState.stage.revealed === revealed ? screenState.stage : undefined,
      )
      expect(projector.top.map((row) => row.rank)).toEqual([1, 2, 3].filter((rank) => rank > PRIZE_PLACES - revealed))
      const phone = await until(() => {
        const s = snapshots.get(draftOnly)
        return s?.stage.name === 'podium' && s.stage.revealed === revealed ? s.stage : undefined
      })
      expect(phone).toEqual(projector)
      if (revealed === PRIZE_PLACES - 1) {
        // A projector rejoining just before first place must still wait for the host.
        screen.disconnect()
        const replacement = client()
        const firstFrame = new Promise<ScreenSnapshot>((resolve) => replacement.once('screen:snapshot', resolve))
        expect(await replacement.emitWithAck('screen:watch', { room: config.roomCode })).toEqual({ ok: true })
        expect((await firstFrame).stage).toEqual(projector)
      }
    }
    expect(screenState?.stage).toMatchObject({
      name: 'podium',
      revealed: PRIZE_PLACES,
      top: [{ name: 'Winner' }, { name: 'Draft', score: 3000 }, { name: 'Wrong', score: 0 }],
    })
    expect(payloads.length).toBeGreaterThan(30)
    let questionFrames = 0
    for (const raw of payloads) {
      const packet = z
        .object({ stage: z.object({ name: z.string(), question: z.unknown().optional() }) })
        .parse(JSON.parse(raw))
      if (packet.stage.name !== 'question') continue
      questionFrames++
      expect(raw).not.toMatch(/"(?:answerLabel|correctIndex)"/)
      expect(JSON.stringify(packet.stage.question)).not.toMatch(/"(?:answer|answerLabel|correctIndex)"/)
    }
    expect(questionFrames).toBeGreaterThan(15)
  } finally {
    clients.forEach((socket) => socket.disconnect())
    await close()
    rmSync(directory, { recursive: true, force: true })
  }
}, 30_000)

it('plays practice then scored rounds over sockets: no practice points, early reveal, leave and new-game', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'wedding-practice-'))
  const config = loadConfig({ DATA_DIR: path.join(directory, 'data'), CONTENT_DIR: path.join(directory, 'content') })
  // Long timers, so any reveal inside a few seconds can only be the early end.
  const quiz = { ...sampleQuiz, questions: sampleQuiz.questions.slice(0, 3).map((q) => ({ ...q, timeLimitSec: 60 })) }
  mkdirSync(config.contentDir, { recursive: true })
  writeFileSync(path.join(config.contentDir, 'quiz.json'), JSON.stringify(quiz))
  const { url, close } = await serve(config)
  const clients: Socket<ServerToClientEvents, ClientToServerEvents>[] = []
  const phones = new Map<Socket, PlayerSnapshot>()
  let screen: ScreenSnapshot | undefined
  let roster: AdminSnapshot['roster'] = []
  function client() {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = connect(url, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      ackTimeout: 3000,
    })
    clients.push(socket)
    socket.on('player:snapshot', (snapshot) => phones.set(socket, snapshot))
    socket.on('screen:snapshot', (snapshot) => (screen = snapshot))
    socket.on('admin:snapshot', (snapshot) => (roster = snapshot.roster))
    return socket
  }
  const phone = (socket: Socket, stage: string, index?: number) =>
    until(() => {
      const s = phones.get(socket)
      return s?.stage.name === stage && (index === undefined || ('index' in s.stage && s.stage.index === index))
        ? s
        : undefined
    })
  const onScreen = (stage: string, index?: number) =>
    until(() =>
      screen?.stage.name === stage && (index === undefined || ('index' in screen.stage && screen.stage.index === index))
        ? screen
        : undefined,
    )
  const right = (index: number) => {
    const q = quiz.questions[index]
    return {
      questionId: q.id,
      answer:
        q.kind === 'map'
          ? { kind: 'map' as const, guess: q.answer }
          : { kind: 'choice' as const, choice: q.correctIndex },
    }
  }
  try {
    const ann = client(),
      ben = client(),
      cat = client(),
      big = client(),
      admin = client()
    const annJoin = await ann.emitWithAck('player:join', { room: config.roomCode, name: 'Ann', lang: 'en' })
    const annToken = PlayerTokenSchema.parse('token' in annJoin ? annJoin.token : null)
    expect(await ben.emitWithAck('player:join', { room: config.roomCode, name: 'Ben', lang: 'en' })).toMatchObject({
      ok: true,
    })
    expect(await cat.emitWithAck('player:join', { room: config.roomCode, name: 'Cat', lang: 'zh' })).toMatchObject({
      ok: true,
    })
    expect(await big.emitWithAck('screen:watch', { room: config.roomCode })).toEqual({ ok: true })
    const login = await admin.emitWithAck('admin:auth', { password: config.adminPassword })
    const adminToken = AdminTokenSchema.parse('token' in login ? login.token : null)
    expect(await admin.emitWithAck('admin:watch', { token: adminToken })).toEqual({ ok: true })
    const host = async (command: AdminCommand) =>
      expect(await admin.emitWithAck('admin:command', { token: adminToken, command })).toEqual({ ok: true })
    const hostNext = () => {
      if (!screen) throw new Error('no screen snapshot yet')
      return host({ type: 'next', from: stageKey(screen.stage) })
    }
    await host({ type: 'set-auto', auto: { on: false } })

    // Leaving the lobby frees the name: Cat comes straight back as "Cat", not "Cat (2)".
    expect(await cat.emitWithAck('player:leave')).toEqual({ ok: true })
    await until(() => (screen?.stage.name === 'lobby' && screen.stage.names.length === 2 ? screen : undefined))
    expect(await cat.emitWithAck('player:join', { room: config.roomCode, name: 'Cat', lang: 'zh' })).toMatchObject({
      ok: true,
    })
    expect(
      (await until(() => (screen?.stage.name === 'lobby' && screen.stage.names.length === 3 ? screen : undefined)))
        .stage,
    ).toEqual({
      name: 'lobby',
      names: ['Ann', 'Ben', 'Cat'],
    })

    // Practice: everyone answers, so the reveal comes a beat after the last lock instead of after 60 s.
    await host({ type: 'start' })
    expect((await onScreen('question', 0)).rounds).toEqual({ practice: 1, scored: 2 })
    expect(screen?.stage.name === 'question' && screen.stage.question.practice).toBe(true)
    for (const socket of [ann, ben]) expect(await socket.emitWithAck('player:submit', right(0))).toEqual({ ok: true })
    expect(screen?.stage.name).toBe('question')
    expect(await cat.emitWithAck('player:submit', right(0))).toEqual({ ok: true })
    const lastLock = Date.now()
    await onScreen('reveal', 0)
    expect(Date.now() - lastLock).toBeGreaterThanOrEqual(ALL_IN_BEAT_MS - 300)
    expect(Date.now() - lastLock).toBeLessThan(ALL_IN_BEAT_MS + 1500)
    const practiced = await phone(ann, 'reveal', 0)
    expect(practiced.me).toMatchObject({ score: 0, rank: null, prevRank: null, gapAbove: null, gapBelow: null })
    expect(practiced.me.lastPoints).toBeGreaterThan(0)
    expect(practiced.stage.name === 'reveal' && practiced.stage.result?.points).toBe(practiced.me.lastPoints)
    await hostNext()
    const practiceBoard = await onScreen('leaderboard', 0)
    expect(
      practiceBoard.stage.name === 'leaderboard' && practiceBoard.stage.rows.map((r) => [r.score, r.prevRank]),
    ).toEqual([
      [0, null],
      [0, null],
      [0, null],
    ])

    // Scored round 1: Cat drops off without answering, which must not leave Ann and Ben waiting 60 s.
    await hostNext()
    await onScreen('question', 1)
    for (const socket of [ann, ben]) expect(await socket.emitWithAck('player:submit', right(1))).toEqual({ ok: true })
    await new Promise((resolve) => setTimeout(resolve, ALL_IN_BEAT_MS + 300))
    expect(screen?.stage.name).toBe('question')
    cat.disconnect()
    const dropped = Date.now()
    await onScreen('reveal', 1)
    // The beat runs from the drop, so a guest refreshing their phone would be back in time.
    expect(Date.now() - dropped).toBeGreaterThanOrEqual(ALL_IN_BEAT_MS - 300)
    expect(Date.now() - dropped).toBeLessThan(ALL_IN_BEAT_MS + 1500)
    const scored = await phone(ann, 'reveal', 1)
    const annPoints = scored.stage.name === 'reveal' ? scored.stage.result?.points : undefined
    expect(annPoints).toBeGreaterThan(0)
    expect(scored.me).toMatchObject({
      score: annPoints,
      rank: 1,
      prevRank: null,
      lastPoints: annPoints,
      gapAbove: null,
    })
    expect(scored.me.gapBelow).toBeGreaterThanOrEqual(0)

    // Ben leaves mid-game: off the board, the counts and the host's list.
    await hostNext()
    await onScreen('leaderboard', 1)
    expect(await ben.emitWithAck('player:leave')).toEqual({ ok: true })
    await until(() => (screen?.players === 2 ? screen : undefined))
    const board = await until(() =>
      screen?.stage.name === 'leaderboard' && screen.stage.rows.length === 2 ? screen.stage.rows : undefined,
    )
    expect(board.map((r) => r.name)).toEqual(['Ann', 'Cat'])
    expect((await until(() => (roster.length === 2 ? roster : undefined))).map((r) => r.name)).toEqual(['Ann', 'Cat'])
    expect(await ben.emitWithAck('player:leave')).toEqual({ ok: false, error: 'not-joined' })

    // After a reset, the old token is from a game that no longer exists.
    await host({ type: 'reset' })
    await onScreen('lobby')
    const again = client()
    expect(
      await again.emitWithAck('player:join', { room: config.roomCode, name: 'Ann', lang: 'en', token: annToken }),
    ).toEqual({
      ok: false,
      error: 'new-game',
    })
    expect(await again.emitWithAck('player:join', { room: config.roomCode, name: 'Ann', lang: 'en' })).toMatchObject({
      ok: true,
    })
  } finally {
    clients.forEach((socket) => socket.disconnect())
    await close()
    rmSync(directory, { recursive: true, force: true })
  }
}, 30_000)
