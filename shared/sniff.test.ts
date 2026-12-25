import { describe, expect, it } from 'vitest'
import { sniffMedia } from './sniff'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

describe('sniffMedia', () => {
  const ftyp = (brand: string) =>
    Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from(`ftyp${brand}`), Buffer.alloc(8)])
  it.each([
    [Buffer.from([0xff, 0xd8, 0xff, 0xe0]), 'image/jpeg'],
    [PNG, 'image/png'],
    [Buffer.from('GIF89a....'), 'image/gif'],
    [Buffer.from('RIFF....WEBPVP8 '), 'image/webp'],
    [ftyp('heic'), 'image/heic'],
    [ftyp('mif1'), 'image/heif'],
    [ftyp('qt  '), 'video/quicktime'],
    [ftyp('isom'), 'video/mp4'],
    [ftyp('mp42'), 'video/mp4'],
    [Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01]), 'video/webm'],
  ])('recognises %#', (bytes, mime) => {
    expect(sniffMedia(bytes)?.mime).toBe(mime)
  })

  it('rejects anything else', () => {
    expect(sniffMedia(Buffer.from('%PDF-1.7'))).toBeNull()
    expect(sniffMedia(ftyp('avif'))).toBeNull()
    expect(sniffMedia(Buffer.alloc(0))).toBeNull()
  })
})
