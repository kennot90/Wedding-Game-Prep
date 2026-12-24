import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import exifr from 'exifr'
import express from 'express'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createAdminAuth } from '../auth'
import {
  EventFileSchema,
  SlideshowSchema,
  SlideshowPhotoSchema,
  PresentationSchema,
  StoredPresentationSchema,
  importAlbums,
  eventInfo,
  type AlbumSettings,
} from '../../../shared/event'
import { slideshowRouter } from '.'

let root: string
let http: Server | undefined
let base: string
const auth = createAdminAuth('photo-test')

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'slideshow-'))
})
afterEach(async () => {
  await new Promise<void>((resolve) => (http ? http.close(() => resolve()) : resolve()))
  http = undefined
  rmSync(root, { recursive: true, force: true })
})

async function start(albums: Record<string, AlbumSettings> = {}) {
  const app = express()
  app.use(
    slideshowRouter({
      contentDir: path.join(root, 'content'),
      dataDir: path.join(root, 'data'),
      albums,
      auth,
      event: eventInfo(EventFileSchema.parse({})),
    }).router,
  )
  http = createServer(app)
  await new Promise<void>((resolve) => http?.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`
}

/** A JPEG with a GPS position and a "turn it on its side" orientation, as a phone writes them. */
async function phonePhoto(width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#88aacc' } })
    .withExif({
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '1/1 17/1 0/1', GPSLongitudeRef: 'E', GPSLongitude: '103/1 51/1 0/1' },
    })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer()
}

function put(album: string, name: string, bytes: Buffer | string) {
  mkdirSync(path.join(root, 'content', 'slideshow', album), { recursive: true })
  writeFileSync(path.join(root, 'content', 'slideshow', album, name), bytes)
}

const slideshow = async () => SlideshowSchema.parse(await (await fetch(`${base}/api/slideshow`)).json())

describe('slideshow albums', () => {
  it('lists each folder as an album in natural order, its pictures in natural order, and skips the rest', async () => {
    const jpeg = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#fff' } })
      .jpeg()
      .toBuffer()
    put('10-later', 'a.jpg', jpeg)
    put('2-first', 'IMG_10.jpg', jpeg)
    put('2-first', 'IMG_2.jpg', jpeg)
    put('2-first', 'notes.txt', 'not a picture')
    put('2-first', '.hidden.jpg', jpeg)
    put('3-empty', 'readme.md', 'nothing to show')
    await start({ '2-first': { title: { en: 'First', zh: '第一' }, perPage: 2 } })

    const { albums } = await slideshow()
    expect(albums.map((a) => [a.id, a.title, a.photos.length])).toEqual([
      ['2-first', { en: 'First', zh: '第一' }, 2],
      ['10-later', { en: 'Later', zh: 'Later' }, 1],
    ])
  })

  it('serves an upright WebP copy with no metadata, never the original', async () => {
    const original = await phonePhoto(400, 300)
    expect(await exifr.gps(original)).toMatchObject({ latitude: expect.closeTo(1.283, 3) })
    put('trip', 'phone.jpg', original)
    await start()
    const [photo] = (await slideshow()).albums[0].photos
    // EXIF orientation 6 is a quarter turn, so the upright picture is taller than wide.
    expect(photo).toMatchObject({ width: 300, height: 400 })
    const res = await fetch(`${base}${photo.url}`)
    expect(res.headers.get('content-type')).toBe('image/webp')
    const bytes = Buffer.from(await res.arrayBuffer())
    expect((await sharp(bytes).metadata()).format).toBe('webp')
    expect(await exifr.gps(bytes).catch(() => undefined)).toBeUndefined()

    expect((await fetch(`${base}/media/slideshow/phone.jpg`)).status).toBe(404)
    expect((await fetch(`${base}/media/slideshow/..%2Fcontent%2Fslideshow%2Ftrip%2Fphone.jpg`)).status).toBe(404)
  })

  it('shrinks a large photo to 1920 on its longest side and never enlarges a small one', async () => {
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#000' } })
      .jpeg()
      .toBuffer()
    const small = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#000' } })
      .png()
      .toBuffer()
    put('sizes', 'a-big.jpg', big)
    put('sizes', 'b-small.png', small)
    await start()
    const sizes = (await slideshow()).albums[0].photos.map((p) => [p.width, p.height])
    expect(sizes).toEqual([
      [1920, 1440],
      [640, 480],
    ])
  })

  it('picks up added and changed photos on the next request, and clears copies of removed ones', async () => {
    const jpeg = (colour: string) =>
      sharp({ create: { width: 30, height: 20, channels: 3, background: colour } })
        .jpeg()
        .toBuffer()
    put('album', 'one.jpg', await jpeg('#f00'))
    await start()
    const [first] = (await slideshow()).albums[0].photos

    put('album', 'two.jpg', await jpeg('#0f0'))
    put('album', 'one.jpg', await jpeg('#00f'))
    utimesSync(path.join(root, 'content', 'slideshow', 'album', 'one.jpg'), new Date(), new Date(Date.now() + 5000))
    const after = (await slideshow()).albums[0].photos
    expect(after).toHaveLength(2)
    expect(after[0].url).not.toBe(first.url)
    expect((await fetch(`${base}${first.url}`)).status).toBe(404)

    rmSync(path.join(root, 'content', 'slideshow', 'album', 'two.jpg'))
    await slideshow()
    expect(readdirSync(path.join(root, 'data', 'slideshow'))).toEqual([path.basename(after[0].url)])
  })

  it('skips a broken picture and has no albums without a slideshow folder', async () => {
    await start()
    expect(await slideshow()).toEqual({ albums: [] })
    put('album', 'broken.jpg', 'not really a jpeg')
    expect(await slideshow()).toEqual({ albums: [] })
  })
})

describe('event file', () => {
  it('takes plain strings or both languages, Chinese defaulting to English', () => {
    const event = EventFileSchema.parse({
      names: 'Alex & Sam',
      date: { en: '12 June 2027' },
      venue: { en: 'The Pavilion', zh: '凉亭' },
    })
    expect(event).toEqual({
      title: { en: 'Wedding celebration', zh: '婚礼庆典', es: 'Celebración de la boda', my: 'မင်္ဂလာဧည့်ခံပွဲ' },
      names: { en: 'Alex & Sam', zh: 'Alex & Sam' },
      date: { en: '12 June 2027', zh: '12 June 2027' },
      venue: { en: 'The Pavilion', zh: '凉亭' },
      albums: {},
    })
  })

  it('refuses a misspelt key, an empty title and a page of four', () => {
    expect(EventFileSchema.safeParse({ nmaes: 'Alex' }).success).toBe(false)
    expect(EventFileSchema.safeParse({ title: '' }).success).toBe(false)
    expect(EventFileSchema.safeParse({ albums: { trip: { perPage: 4 } } }).success).toBe(false)
  })
})

describe('host slideshow editor', () => {
  it('keeps drafts private, publishes a clean copy, survives restart and rejects stale changes', async () => {
    await start()
    const login = auth.login('photo-test', Date.now())
    if (!login.ok) throw new Error('test login failed')
    const endpoint = () => base + '/api/admin/slideshow'
    const initial = PresentationSchema.parse(await (await fetch(base + '/api/slideshow')).json())
    const headers = { 'x-admin-token': login.token }
    const put = (body: unknown) =>
      fetch(endpoint(), {
        method: 'PUT',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
    expect((await fetch(endpoint(), { method: 'PUT' })).status).toBe(401)
    expect((await fetch(endpoint() + '/photos', { method: 'POST' })).status).toBe(401)
    expect((await fetch(endpoint() + '/originals')).status).toBe(401)
    const upload = (data: Buffer) =>
      fetch(endpoint() + '/photos', {
        method: 'POST',
        headers: { ...headers, 'content-type': 'image/jpeg' },
        body: new Uint8Array(data),
      })
    expect((await upload(Buffer.from('bad photo'))).status).toBe(422)
    const photo = SlideshowPhotoSchema.parse(await (await upload(await phonePhoto(400, 300))).json())
    expect(photo).toMatchObject({ width: 300, height: 400 })
    expect((await fetch(base + photo.url)).status).toBe(404)
    const draft = {
      ...initial,
      seconds: 5,
      albums: [{ id: 'trip', title: { en: 'Trip' }, photos: [photo] }],
    }
    expect((await put({ ...draft, seconds: 0 })).status).toBe(400)
    expect((await put({ ...draft, albums: [{ ...draft.albums[0], photos: Array(4).fill(photo) }] })).status).toBe(400)
    expect((await put({ ...draft, albums: [{ ...draft.albums[0], slideSizes: [1] }] })).status).toBe(400)
    const saved = PresentationSchema.parse(await (await put(draft)).json())
    expect(saved.albums[0].photos).toEqual([photo])
    expect(saved.version).not.toBe(initial.version)
    expect((await put(initial)).status).toBe(409)
    expect((await fetch(base + '/api/slideshow?since=' + saved.version)).status).toBe(204)
    await new Promise<void>((resolve) => http?.close(() => resolve()))
    await start()
    expect(await (await fetch(base + '/api/slideshow')).json()).toEqual(saved)
    const response = await fetch(base + photo.url)
    expect(response.headers.get('content-type')).toBe('image/webp')
    expect((await sharp(Buffer.from(await response.arrayBuffer())).metadata()).exif).toBeUndefined()
    expect((await put({ ...saved, albums: [] })).status).toBe(200)
    expect((await fetch(base + photo.url)).status).toBe(404)
  })

  it('refuses external photo URLs and preserves original albums when editing a copy', async () => {
    put('garden', 'one.jpg', await phonePhoto(400, 300))
    await start()
    const login = auth.login('photo-test', Date.now())
    if (!login.ok) throw new Error('test login failed')
    const initial = PresentationSchema.parse(await (await fetch(base + '/api/slideshow')).json())
    const photo = initial.albums[0].photos[0]
    const originalUrl = photo.url
    const save = () =>
      fetch(base + '/api/admin/slideshow', {
        method: 'PUT',
        headers: { 'x-admin-token': login.token, 'content-type': 'application/json' },
        body: JSON.stringify(initial),
      })
    photo.url = 'https://example.org/photo.jpg'
    expect((await save()).status).toBe(400)
    photo.url = originalUrl
    const saved = PresentationSchema.parse(await (await save()).json())
    expect(saved.albums[0].photos[0].url).not.toBe(originalUrl)
    expect((await fetch(base + saved.albums[0].photos[0].url)).status).toBe(200)
    expect(readdirSync(path.join(root, 'content/slideshow/garden'))).toEqual(['one.jpg'])
  })
})

describe('converting old multi-slide albums', () => {
  const photos = Array.from({ length: 5 }, (_, i) => ({ url: '/photo-' + i, width: 60, height: 40 }))
  const album = { id: 'trip', title: { en: 'Our trip', zh: '我们的旅行' }, photos, perPage: 3 }
  it('retains order, translations and custom groupings when reopening a saved slideshow', () => {
    const saved = StoredPresentationSchema.parse({
      version: 'old',
      seconds: 7,
      welcomeSeconds: 12,
      event: eventInfo(EventFileSchema.parse({})),
      albums: [{ ...album, slideSizes: [1, 3, 1] }],
    })
    expect(saved.albums.map((a) => a.photos.length)).toEqual([1, 3, 1])
    expect(saved.albums.flatMap((a) => a.photos)).toEqual(photos)
    expect(saved.albums[1].title).toEqual({ en: 'Our trip · 2', zh: '我们的旅行 · 2' })
    expect(StoredPresentationSchema.parse(saved)).toEqual(saved)
  })
  it('retains balanced groups from folder imports, including when another ID has the same suffix', () => {
    const albums = importAlbums([
      { ...album, photos: photos.slice(0, 4) },
      { ...album, id: 'trip-slide-2' },
    ])
    expect(albums.map((a) => a.photos.length)).toEqual([2, 2, 3, 2])
    expect(new Set(albums.map((a) => a.id)).size).toBe(4)
  })
})
