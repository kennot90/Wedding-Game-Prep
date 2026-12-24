import { mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import exifr from 'exifr'
import express from 'express'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EventFileSchema, SlideshowSchema, type AlbumSettings } from '../../../shared/event'
import { slideshowRouter } from '.'

let root: string
let http: Server | undefined
let base: string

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
  app.use(slideshowRouter({ contentDir: path.join(root, 'content'), dataDir: path.join(root, 'data'), albums }))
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
    expect(albums.map((a) => [a.id, a.title, a.perPage, a.photos.length])).toEqual([
      ['2-first', { en: 'First', zh: '第一' }, 2, 2],
      ['10-later', { en: 'Later', zh: 'Later' }, 3, 1],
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
