import { createHash } from 'node:crypto'
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { mountEditor } from './editor'
import type { AdminAuth } from '../auth'
import type { EventInfo } from '../../../shared/event'
import { Router } from 'express'
import sharp from 'sharp'
import {
  importAlbums,
  MAX_ALBUM_PHOTOS,
  titleFromFolder,
  type Album,
  type AlbumSettings,
  type Slideshow,
  type SlideshowPhoto,
} from '../../../shared/event'
import { albumFolders, picturesIn } from './sources'

// The big screen's photo albums. Each folder in CONTENT_DIR/slideshow is an album. Its pictures are copied to
// DATA_DIR/slideshow as WebP: turned upright from their EXIF, at most 1920 px, and with every bit of metadata
// (GPS included) left behind, so only those copies are ever served. The copies are made on start and again
// whenever the screen asks for the albums, so photos dropped in while the server runs show on the next reload.

const LONGEST_SIDE = 1920
const QUALITY = 82
/** Part of every copy's name: bump it when the copies should be made again, say at another size. */
const RECIPE = 'v1'
const COPY_FILE = /^[0-9a-f]{16}\.webp$/

export interface SlideshowDeps {
  contentDir: string
  dataDir: string
  /** From event.json: titles and photos per page, by folder name. */
  albums: Record<string, AlbumSettings>
  auth: AdminAuth
  event: EventInfo
}

export function slideshowRouter({ contentDir, dataDir, albums: settings, auth, event }: SlideshowDeps) {
  const router = Router()
  const sourceDir = path.join(contentDir, 'slideshow')
  const copyDir = path.join(dataDir, 'slideshow')
  const sizes = new Map<string, { width: number; height: number }>()

  async function copyOf(source: string, key: string): Promise<SlideshowPhoto> {
    const file = path.join(copyDir, `${key}.webp`)
    let size = sizes.get(key)
    if (!size) {
      const existing = await sharp(file)
        .metadata()
        .catch(() => null)
      if (existing?.width && existing.height) size = { width: existing.width, height: existing.height }
    }
    if (!size) {
      const partial = `${file}.part`
      const made = await sharp(source, { limitInputPixels: 100_000_000 })
        .rotate()
        .resize({ width: LONGEST_SIDE, height: LONGEST_SIDE, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: QUALITY })
        .toFile(partial)
      await rename(partial, file)
      size = { width: made.width, height: made.height }
    }
    sizes.set(key, size)
    return { url: `/media/slideshow/${key}.webp`, ...size }
  }

  async function prepare(): Promise<Slideshow> {
    await mkdir(copyDir, { recursive: true })
    const albums: (Album & Pick<AlbumSettings, 'perPage'>)[] = []
    const keep = new Set<string>()
    for (const folder of await albumFolders(sourceDir)) {
      const photos: SlideshowPhoto[] = []
      for (const name of await picturesIn(path.join(sourceDir, folder))) {
        const source = path.join(sourceDir, folder, name)
        try {
          const info = await stat(source)
          const key = createHash('sha256')
            .update([RECIPE, folder, name, info.size, info.mtimeMs].join('\0'))
            .digest('hex')
            .slice(0, 16)
          photos.push(await copyOf(source, key))
          keep.add(`${key}.webp`)
        } catch (err) {
          console.warn(`slideshow: skipped ${folder}/${name}: ${err instanceof Error ? err.message : String(err)}`)
        }
      }
      if (photos.length === 0) continue
      const own = settings[folder]
      albums.push({
        id: folder,
        title: own?.title ?? titleFromFolder(folder),
        perPage: own?.perPage ?? MAX_ALBUM_PHOTOS,
        photos,
      })
    }
    // Copies of photos since removed or changed, and any half-written file, go.
    for (const name of await readdir(copyDir)) {
      if (!keep.has(name)) await rm(path.join(copyDir, name), { force: true })
    }
    return { albums: importAlbums(albums) }
  }

  /** One pass at a time: requests that arrive during a pass share its result. */
  let running: Promise<Slideshow> | null = null
  const current = () => {
    running ??= prepare().finally(() => {
      running = null
    })
    return running
  }
  current().catch((err: unknown) => console.error('slideshow: could not prepare the photos', err))

  const readEvent = mountEditor(router, dataDir, auth, event, current)

  router.get('/media/slideshow/:file', (req, res) => {
    if (!COPY_FILE.test(req.params.file)) return res.sendStatus(404)
    // The name changes whenever the photo does, so a browser may keep it for good.
    res.sendFile(
      req.params.file,
      {
        root: copyDir,
        dotfiles: 'deny',
        headers: {
          'Content-Type': 'image/webp',
          'Cache-Control': 'private, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      },
      (err) => {
        if (err && !res.headersSent) res.sendStatus(404)
      },
    )
  })

  return { router, readEvent }
}
