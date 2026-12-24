import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { copyFile, readdir, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import express, { type Router } from 'express'
import sharp from 'sharp'
import {
  defaultTiming,
  PresentationSchema,
  StoredPresentationSchema,
  type EventInfo,
  type Presentation,
  type Slideshow,
  type SlideshowPhoto,
} from '../../../shared/event'
import type { AdminAuth } from '../auth'

const prefix = '/media/presentation/'
const managed = /^\/media\/presentation\/[a-f0-9-]{36}\.webp$/
const photos = (show: Slideshow) => show.albums.flatMap((album) => album.photos)

// A photo is private until its URL belongs to the published manifest. An interrupted upload
// never changes what guests see. Retire unreferenced files after a day to allow retries.
export function mountEditor(
  router: Router,
  dataDir: string,
  auth: AdminAuth,
  event: EventInfo,
  original: () => Promise<Slideshow>,
) {
  const dir = path.join(dataDir, 'presentation')
  const manifest = path.join(dir, 'show.json')
  mkdirSync(dir, { recursive: true })
  let published: Presentation | null = existsSync(manifest)
    ? StoredPresentationSchema.parse(JSON.parse(readFileSync(manifest, 'utf8')))
    : null
  const version = () => published?.version ?? 'original'
  const fileOf = (url: string) => path.join(dir, path.basename(url))
  const visible = (url: string) => published && photos(published).some((p) => p.url === url)
  const cleanup = async () => {
    for (const name of await readdir(dir)) {
      const url = prefix + name
      if (!managed.test(url) || visible(url)) continue
      const file = fileOf(url)
      if ((await stat(file)).mtimeMs < Date.now() - 86400000 && !visible(url)) await rm(file, { force: true })
    }
  }
  const clean = () => void cleanup().catch(() => console.warn('Could not clean up unused slideshow copies'))
  clean()

  router.get('/api/slideshow', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    if (req.query.since === version()) return res.status(204).end()
    try {
      const show = published ?? { ...(await original()), event, ...defaultTiming, version: 'original' }
      res.json(show)
    } catch (err) {
      next(err)
    }
  })
  router.get(prefix + ':file', (req, res) => {
    const url = prefix + req.params.file
    if (!managed.test(url) || !visible(url)) return res.sendStatus(404)
    res.sendFile(fileOf(url), {
      headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
    })
  })

  const api = '/api/admin/slideshow'
  router.use(api, (req, res, next) => {
    if (!auth.verify(req.header('x-admin-token'))) return res.sendStatus(401)
    next()
  })
  router.get(api + '/originals', async (_req, res, next) => {
    try {
      res.setHeader('Cache-Control', 'no-store')
      res.json(await original())
    } catch (err) {
      next(err)
    }
  })
  router.post(
    api + '/photos',
    express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: '30mb' }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body)) return res.sendStatus(415)
      const url = prefix + randomUUID() + '.webp'
      try {
        const image = sharp(req.body, { limitInputPixels: 100_000_000 })
        const { format } = await image.metadata()
        if (!format || !['jpeg', 'png', 'webp'].includes(format)) return res.sendStatus(415)
        const { width, height } = await image
          .rotate()
          .resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 85 })
          .toFile(fileOf(url))
        res.json({ url, width, height })
      } catch {
        res.sendStatus(422)
      }
    },
  )

  router.put(api, express.json({ limit: '1mb' }), async (req, res, next) => {
    const result = PresentationSchema.safeParse(req.body)
    if (!result.success) return res.sendStatus(400)
    const show = result.data
    if (show.version !== version()) return res.sendStatus(409)
    try {
      // Freeze folder photos too. Moving a source folder later must not break a saved show.
      const allowed = new Map<string, SlideshowPhoto>()
      if (photos(show).some((p) => !managed.test(p.url))) {
        for (const p of photos(await original())) allowed.set(p.url, p)
      }
      for (const photo of photos(show)) {
        if (!managed.test(photo.url)) {
          if (!allowed.has(photo.url)) return res.sendStatus(400)
          const dest = prefix + randomUUID() + '.webp'
          await copyFile(path.join(dataDir, 'slideshow', path.basename(photo.url)), fileOf(dest))
          photo.url = dest
        }
        const { width, height } = await sharp(fileOf(photo.url))
          .metadata()
          .catch(() => ({ width: 0, height: 0 }))
        if (!width || !height) return res.sendStatus(400)
        Object.assign(photo, { width, height })
      }
      // No await between the final revision check and the atomic rename.
      if (show.version !== version()) return res.sendStatus(409)
      show.version = randomUUID()
      writeFileSync(manifest + '.tmp', JSON.stringify(show))
      renameSync(manifest + '.tmp', manifest)
      published = show
      res.json(show)
      clean()
    } catch (err) {
      next(err)
    }
  })
  return () => published?.event ?? event
}
