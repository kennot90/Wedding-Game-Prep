import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer, type Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import exifr from 'exifr'
import express from 'express'
import sharp from 'sharp'
import { Server } from 'socket.io'
import { afterEach, describe, expect, it } from 'vitest'
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/protocol'
import { QuizSchema, type QuizInput } from '../../../shared/quiz'
import { createAdminAuth } from '../auth'
import { loadConfig, type Config } from '../config'
import { registerGame } from '../game'
import { command, createRoom, replaceQuiz } from '../game/room'
import { loadRooms, saveQuiz, saveRooms } from '../game/storage'
import { sampleQuiz } from '../sampleQuiz'
import { quizEditorRouter } from '.'

const weddingQuiz: QuizInput = {
  id: 'our-story',
  title: { en: 'Our Story', zh: '我们的故事' },
  questions: [
    {
      id: 'first-date',
      kind: 'choice',
      prompt: { en: 'Where was our first date?', zh: '我们第一次约会在哪里？' },
      timeLimitSec: 20,
      options: [
        { en: 'Hawker centre', zh: '小贩中心' },
        { en: 'Cinema', zh: '电影院' },
      ],
      correctIndex: 0,
    },
  ],
}

let root: string
let config: Config
let http: HttpServer | undefined
let base: string
let token: string

/** `started`: the saved game is already on question 1, as if the host pressed Start before a restart. */
async function start({ started = false } = {}) {
  root = mkdtempSync(path.join(tmpdir(), 'quiz-editor-'))
  config = loadConfig({ DATA_DIR: path.join(root, 'data'), CONTENT_DIR: path.join(root, 'content') })
  if (started) {
    const playing = command(createRoom(config.roomCode, sampleQuiz), { type: 'start' }, Date.now())
    if (!playing.ok) throw new Error(playing.error)
    saveRooms(config, [playing.room], Date.now())
  }
  const auth = createAdminAuth('secret')
  const login = auth.login('secret', 0)
  if (!login.ok) throw new Error('login failed')
  token = login.token
  const app = express()
  http = createServer(app)
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http)
  const game = registerGame({ io, config, auth })
  app.use(quizEditorRouter({ config, auth, game }))
  await new Promise<void>((resolve) => http?.listen(0, resolve))
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`
}

afterEach(async () => {
  if (!http) return
  const closing = http
  http = undefined
  await new Promise((resolve) => closing.close(resolve))
  rmSync(root, { recursive: true, force: true })
})

/** Test-only: response bodies are asserted on, not trusted. */
const json = (res: Response): Promise<any> => res.json()

const put = (body: unknown, headers: Record<string, string> = { 'x-admin-token': token }) =>
  fetch(`${base}/api/admin/quiz`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })

function uploadPhoto(bytes: Buffer, headers: Record<string, string> = { 'x-admin-token': token }) {
  const form = new FormData()
  form.append('file', new Blob([bytes], { type: 'image/jpeg' }), 'clue.jpg')
  return fetch(`${base}/api/admin/quiz/photos`, { method: 'POST', headers, body: form })
}

describe('replaceQuiz', () => {
  it('swaps the quiz only while guests are waiting in the lobby', () => {
    const lobby = createRoom('1234' as Config['roomCode'], sampleQuiz)
    const edited = { ...sampleQuiz, title: { en: 'Edited', zh: '已编辑' } }
    const replaced = replaceQuiz(lobby, edited)
    expect(replaced.ok && replaced.room.quiz.title.en).toBe('Edited')

    const playing = command(lobby, { type: 'start' }, 0)
    if (!playing.ok) throw new Error(playing.error)
    expect(replaceQuiz(playing.room, edited)).toEqual({ ok: false, error: 'not-in-lobby' })
  })
})

describe('restarting after a quiz edit', () => {
  it('a lobby takes the newer quiz.json, a running game still refuses it', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'quiz-editor-restart-'))
    try {
      const cfg = loadConfig({ DATA_DIR: path.join(dir, 'data'), CONTENT_DIR: path.join(dir, 'content') })
      const lobby = createRoom(cfg.roomCode, sampleQuiz)
      saveRooms(cfg, [lobby], 0)
      saveQuiz(cfg, QuizSchema.parse(weddingQuiz))
      expect(loadRooms(cfg, 0).get(cfg.roomCode)?.quiz.id).toBe('our-story')

      const playing = command(lobby, { type: 'start' }, 0)
      if (!playing.ok) throw new Error(playing.error)
      saveRooms(cfg, [playing.room], 0)
      expect(() => loadRooms(cfg, 0)).toThrow(/differs from quiz.json/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('quiz editor routes', () => {
  it('refuses every route without the admin token', async () => {
    await start()
    expect((await fetch(`${base}/api/admin/quiz`)).status).toBe(401)
    expect((await put(weddingQuiz, {})).status).toBe(401)
    expect((await put(weddingQuiz, { 'x-admin-token': 'not-a-real-admin-token' })).status).toBe(401)
    expect((await uploadPhoto(Buffer.from('jpeg'), {})).status).toBe(401)
  })

  it('names the missing translation and keeps the old quiz', async () => {
    await start()
    const missingChinese = {
      ...weddingQuiz,
      questions: [{ ...weddingQuiz.questions[0], prompt: { en: 'Where was our first date?', zh: '' } }],
    }
    const res = await put(missingChinese)
    expect(res.status).toBe(400)
    const body = await json(res)
    expect(body).toMatchObject({ ok: false, error: 'invalid-quiz' })
    expect(body.issues).toEqual([{ path: 'questions.0.prompt.zh', message: expect.any(String) }])
    expect(existsSync(path.join(config.contentDir, 'quiz.json'))).toBe(false)

    const bad = await fetch(`${base}/api/admin/quiz`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-admin-token': token },
      body: '{not json',
    })
    expect(bad.status).toBe(400)
    expect(await json(bad)).toEqual({ ok: false, error: 'invalid' })
  })

  it('saves in the lobby, serves the new quiz and survives a restart', async () => {
    await start()
    const res = await put(weddingQuiz)
    expect(res.status).toBe(200)
    expect((await json(res)).quiz.questions[0].maxPoints).toBe(1000)

    const current = await json(await fetch(`${base}/api/admin/quiz`, { headers: { 'x-admin-token': token } }))
    expect(current).toMatchObject({ ok: true, editable: true, quiz: { id: 'our-story' } })
    const saved = JSON.parse(readFileSync(path.join(config.contentDir, 'quiz.json'), 'utf8'))
    expect(saved.questions[0].id).toBe('first-date')

    // The game state was written in the same step, so a restart loads the edited quiz without complaint.
    expect(loadRooms(config, Date.now()).get(config.roomCode)?.quiz.id).toBe('our-story')
  })

  it('reports a failed quiz.json write as a server error and keeps the old quiz live', async () => {
    await start()
    // A directory where quiz.json belongs makes the final rename fail, like a read-only content folder would.
    mkdirSync(path.join(config.contentDir, 'quiz.json', 'blocked'), { recursive: true })
    const res = await put(weddingQuiz)
    expect(res.status).toBe(500)
    expect(await json(res)).toEqual({ ok: false, error: 'server' })
    const current = await json(await fetch(`${base}/api/admin/quiz`, { headers: { 'x-admin-token': token } }))
    expect(current.quiz.id).toBe(sampleQuiz.id)
  })

  it('refuses a save from a copy that is older than the saved quiz', async () => {
    await start()
    const opened = await json(await fetch(`${base}/api/admin/quiz`, { headers: { 'x-admin-token': token } }))
    const first = await put(weddingQuiz, { 'x-admin-token': token, 'if-match': opened.version })
    expect(first.status).toBe(200)
    const { version } = await json(first)
    expect(version).not.toBe(opened.version)

    // A second device still holding the copy it opened earlier.
    const stale = await put(sampleQuiz, { 'x-admin-token': token, 'if-match': opened.version })
    expect(stale.status).toBe(409)
    expect(await json(stale)).toEqual({ ok: false, error: 'changed-elsewhere' })
    const current = await json(await fetch(`${base}/api/admin/quiz`, { headers: { 'x-admin-token': token } }))
    expect(current).toMatchObject({ quiz: { id: 'our-story' }, version })

    // Choosing "replace with mine" saves without a version.
    expect((await put(sampleQuiz)).status).toBe(200)
  })

  it('refuses with 409 once the game has started', async () => {
    await start({ started: true })
    const current = await json(await fetch(`${base}/api/admin/quiz`, { headers: { 'x-admin-token': token } }))
    expect(current.editable).toBe(false)
    const res = await put(weddingQuiz)
    expect(res.status).toBe(409)
    expect(await json(res)).toEqual({ ok: false, error: 'not-in-lobby' })
    expect(existsSync(path.join(config.contentDir, 'quiz.json'))).toBe(false)
  })

  it('reads the GPS from a clue photo and stores a copy without it', async () => {
    await start()
    const withGps = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#f7dfe3' } })
      .withExif({
        IFD3: {
          GPSLatitudeRef: 'N',
          GPSLatitude: '1/1 17/1 0/1',
          GPSLongitudeRef: 'E',
          GPSLongitude: '103/1 51/1 0/1',
        },
      })
      .jpeg()
      .toBuffer()
    const res = await uploadPhoto(withGps)
    expect(res.status).toBe(200)
    const body = await json(res)
    expect(body).toMatchObject({ ok: true, width: 1600, height: 800 })
    expect(body.gps.lat).toBeCloseTo(1.2833, 3)
    expect(body.gps.lng).toBeCloseTo(103.85, 3)
    expect(body.src).toMatch(/^\/media\/quiz\/[0-9a-f]{24}\.webp$/)

    const stored = readFileSync(path.join(config.contentDir, 'media', path.basename(body.src)))
    expect((await sharp(stored).metadata()).format).toBe('webp')
    expect(await exifr.gps(stored).catch(() => undefined)).toBeUndefined()

    const notPhoto = await uploadPhoto(Buffer.from('this is not a photo at all'))
    expect(notPhoto.status).toBe(415)
    expect(await json(notPhoto)).toEqual({ ok: false, error: 'wrong-type' })
  })
})
