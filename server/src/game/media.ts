import { realpathSync } from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import type { AdminAuth } from '../auth'
import type { Config } from '../config'
import { currentIndex, type Room } from './model'
import { phoneCopies } from './phoneCopy'

export function quizMedia(config: Config, auth: AdminAuth, rooms: () => Iterable<Room>): Router {
  const router = Router()
  const phoneCopy = phoneCopies(path.join(config.dataDir, 'phone-photos'))
  router.get('/:file', (req, res) => {
    const file = req.params.file
    if (!file || file === '.' || file === '..' || /[/\\\0]/.test(file)) {
      res.sendStatus(404)
      return
    }
    const referenced = [...rooms()].some((room) =>
      room.quiz.questions.some((q, i) => {
        if (i > currentIndex(room) || !q.media) return false
        const sources = [q.media.src, ...(q.media.type === 'video' && q.media.poster ? [q.media.poster] : [])]
        return sources.some(
          (src) => src === file || src === `/media/quiz/${encodeURIComponent(file)}` || src === `/media/quiz/${file}`,
        )
      }),
    )
    if (!referenced && !auth.verify(req.headers['x-admin-token'])) {
      res.sendStatus(404)
      return
    }
    let target: string
    try {
      const root = realpathSync(path.join(config.contentDir, 'media'))
      target = realpathSync(path.join(root, file))
      if (path.dirname(target) !== root) {
        res.sendStatus(404)
        return
      }
    } catch {
      res.sendStatus(404)
      return
    }
    const send = (file: string) => {
      res.setHeader('Cache-Control', 'private, max-age=3600')
      res.sendFile(file, (error) => {
        if (error && !res.headersSent) res.sendStatus(404)
      })
    }
    // An error here must never reach the process: an unhandled rejection would stop the game for everyone.
    void chooseCopy(target, req.query.size === 'phone')
      .then(send)
      .catch((error: unknown) => {
        console.error('Quiz media failed, sending the full photo', target, error)
        if (!res.headersSent) send(target)
      })
  })

  /** A failed phone copy must not cost a guest the clue, so it falls back to the full photo. */
  async function chooseCopy(target: string, forPhone: boolean): Promise<string> {
    if (!forPhone) return target
    try {
      return (await phoneCopy(target)) ?? target
    } catch (error) {
      console.error('Phone copy failed, sending the full photo', target, error)
      return target
    }
  }

  return router
}
