import { createHash } from 'node:crypto'
import path from 'node:path'
import express, { Router, type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import type { ZodIssue } from 'zod'
import { PHOTO_MAX_BYTES } from '../../../shared/photos'
import { QuizSchema, type LatLng, type Quiz } from '../../../shared/quiz'
import type { AdminAuth } from '../auth'
import type { Config } from '../config'
import type { Game } from '../game'
import { photoMime, sniffMedia } from '../../../shared/sniff'
import { prepareCluePhoto } from './photo'

// The host's quiz editor on /admin. Every route is admin only.
//   GET  /api/admin/quiz         → QuizResponse
//   PUT  /api/admin/quiz         QuizInput → SaveResponse   (409 unless the game is in the lobby,
//                                or when an If-Match version is sent and the saved quiz has changed since)
//   POST /api/admin/quiz/photos  multipart: file → PhotoResponse

export interface QuizEditorDeps {
  config: Config
  auth: AdminAuth
  game: Pick<Game, 'hostRoom' | 'replaceQuiz'>
}

export type QuizIssue = { path: string; message: string }
type Refusal = { ok: false; error: string; issues?: QuizIssue[] }
export type QuizResponse = { ok: true; quiz: Quiz; version: string; editable: boolean }
export type SaveResponse = { ok: true; quiz: Quiz; version: string } | Refusal
export type PhotoResponse = { ok: true; src: string; gps: LatLng | null; width: number; height: number } | Refusal

const receivePhoto = multer({
  storage: multer.memoryStorage(),
  // Multer signals the limit when it is reached. Allow exactly the advertised size.
  limits: { fileSize: PHOTO_MAX_BYTES + 1, files: 1, fields: 0 },
}).single('file')

const toIssue = (issue: ZodIssue): QuizIssue => ({ path: issue.path.join('.'), message: issue.message })

/** Changes whenever the saved quiz does, so an editor can tell that its copy is out of date. */
export const quizVersion = (quiz: Quiz) => createHash('sha256').update(JSON.stringify(quiz)).digest('hex').slice(0, 16)

export function quizEditorRouter({ config, auth, game }: QuizEditorDeps): Router {
  const router = Router()
  const refuse = (res: Response, status: number, body: Refusal) => res.status(status).json(body)

  router.use('/api/admin/quiz', (req, res, next) => {
    if (auth.verify(req.header('x-admin-token'))) return next()
    refuse(res, 401, { ok: false, error: 'unauthorized' })
  })

  router.get('/api/admin/quiz', (_req, res) => {
    const room = game.hostRoom()
    const body: QuizResponse = {
      ok: true,
      quiz: room.quiz,
      version: quizVersion(room.quiz),
      editable: room.phase.name === 'lobby',
    }
    res.setHeader('Cache-Control', 'no-store')
    res.json(body)
  })

  router.put('/api/admin/quiz', express.json({ limit: '1mb' }), (req, res) => {
    const parsed = QuizSchema.safeParse(req.body)
    if (!parsed.success)
      return refuse(res, 400, { ok: false, error: 'invalid-quiz', issues: parsed.error.issues.map(toIssue) })
    // Two devices editing at once: a save from the older copy would silently undo the other one's save.
    const basedOn = req.header('if-match')
    if (basedOn !== undefined && basedOn !== quizVersion(game.hostRoom().quiz))
      return refuse(res, 409, { ok: false, error: 'changed-elsewhere' })
    const result = game.replaceQuiz(parsed.data)
    if (!result.ok) return refuse(res, 409, { ok: false, error: result.error })
    const body: SaveResponse = { ok: true, quiz: result.room.quiz, version: quizVersion(result.room.quiz) }
    res.json(body)
  })

  router.post('/api/admin/quiz/photos', (req, res) => {
    receivePhoto(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError)
        return refuse(res, err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, {
          ok: false,
          error: err.code === 'LIMIT_FILE_SIZE' ? 'too-large' : 'invalid',
        })
      if (err) return refuse(res, 500, { ok: false, error: 'server' })
      void storePhoto(req, res)
    })
  })

  async function storePhoto(req: Request, res: Response) {
    if (!req.file) return refuse(res, 400, { ok: false, error: 'no-file' })
    if (req.file.size > PHOTO_MAX_BYTES) return refuse(res, 413, { ok: false, error: 'too-large' })
    const media = sniffMedia(req.file.buffer.subarray(0, 64))
    if (media?.kind !== 'image') return refuse(res, 415, { ok: false, error: 'wrong-type' })
    // sharp's prebuilt binaries cannot decode HEIC, the iPhone default.
    if (media.mime === 'image/heic' || media.mime === 'image/heif')
      return refuse(res, 415, { ok: false, error: 'heic' })
    if (!photoMime(media)) return refuse(res, 415, { ok: false, error: 'wrong-type' })
    try {
      const photo = await prepareCluePhoto(req.file.buffer, path.join(config.contentDir, 'media'))
      const body: PhotoResponse = {
        ok: true,
        src: `/media/quiz/${photo.file}`,
        gps: photo.gps,
        width: photo.width,
        height: photo.height,
      }
      res.json(body)
    } catch (error) {
      console.error('quiz photo failed', error)
      refuse(res, 415, { ok: false, error: 'unreadable' })
    }
  }

  // express.json's errors (bad JSON, too large) and anything thrown above, such as a failed quiz.json write.
  router.use('/api/admin/quiz', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const type = typeof err === 'object' && err !== null && 'type' in err ? String(err.type) : ''
    if (type === 'entity.too.large') return refuse(res, 413, { ok: false, error: 'too-large' })
    if (type.startsWith('entity.')) return refuse(res, 400, { ok: false, error: 'invalid' })
    console.error('quiz editor failed', err)
    refuse(res, 500, { ok: false, error: 'server' })
  })

  return router
}
