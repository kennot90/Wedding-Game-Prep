import { mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { phoneCopies } from './phoneCopy'

let root: string
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'wedding-phone-'))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const photo = (file: string, width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#c98aa0' } })
    .webp()
    .toFile(path.join(root, file))

describe('phone copies of clue photos', () => {
  it('shrinks a projector-sized photo to fit 1080 px, keeping its shape', async () => {
    await photo('tall.webp', 936, 1600)
    const copy = await phoneCopies(path.join(root, 'cache'))(path.join(root, 'tall.webp'))
    expect(await sharp(copy!).metadata()).toMatchObject({ format: 'webp', width: 632, height: 1080 })
  })

  it('never enlarges a small photo', async () => {
    await photo('small.webp', 640, 480)
    const copy = await phoneCopies(path.join(root, 'cache'))(path.join(root, 'small.webp'))
    expect(await sharp(copy!).metadata()).toMatchObject({ width: 640, height: 480 })
  })

  it('makes one copy when a whole room asks at once, and reuses it after', async () => {
    await photo('wide.webp', 1600, 1067)
    const phoneCopy = phoneCopies(path.join(root, 'cache'))
    const copies = await Promise.all(Array.from({ length: 50 }, () => phoneCopy(path.join(root, 'wide.webp'))))
    expect(new Set(copies).size).toBe(1)
    expect(await phoneCopy(path.join(root, 'wide.webp'))).toBe(copies[0])
    expect(readdirSync(path.join(root, 'cache'))).toHaveLength(1)
  })

  it('makes a fresh copy when the photo is replaced under the same name', async () => {
    const phoneCopy = phoneCopies(path.join(root, 'cache'))
    await photo('clue.webp', 1600, 1067)
    const first = await phoneCopy(path.join(root, 'clue.webp'))
    await photo('clue.webp', 1600, 900)
    utimesSync(path.join(root, 'clue.webp'), new Date(), new Date(Date.now() + 5000))
    const second = await phoneCopy(path.join(root, 'clue.webp'))
    expect(second).not.toBe(first)
    expect(await sharp(second!).metadata()).toMatchObject({ width: 1080, height: 608 })
  })

  it('leaves videos alone and fails on an unreadable photo, so the caller can send the original', async () => {
    const phoneCopy = phoneCopies(path.join(root, 'cache'))
    writeFileSync(path.join(root, 'clip.mp4'), 'video')
    writeFileSync(path.join(root, 'broken.jpg'), 'not a photo')
    expect(await phoneCopy(path.join(root, 'clip.mp4'))).toBeNull()
    await expect(phoneCopy(path.join(root, 'broken.jpg'))).rejects.toThrow()
  })
})
