import { PHOTO_TYPES } from './photos'

// Recognize unsupported formats too, so the editor can explain how to export a compatible copy.
export type ImageMime = (typeof PHOTO_TYPES)[number] | 'image/heic' | 'image/heif' | 'image/gif'
export type VideoMime = 'video/mp4' | 'video/quicktime' | 'video/webm'
export type MediaType = { kind: 'image'; mime: ImageMime } | { kind: 'video'; mime: VideoMime }

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end))

const startsWith = (bytes: Uint8Array, sig: number[]) => sig.every((b, i) => bytes[i] === b)

const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx'])
const HEIF_BRANDS = new Set(['mif1', 'msf1'])
const QUICKTIME_BRANDS = new Set(['qt  '])
const MP4_BRANDS = new Set([
  'isom',
  'iso2',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'M4VP',
  'dash',
  'MSNV',
  '3gp4',
  '3gp5',
  '3gp6',
])

/**
 * The type of a media file from its first bytes. The browser's declared MIME is not trusted:
 * it can be empty (HEIC on Android) or wrong, and a renamed file would otherwise be served as an image.
 */
export function sniffMedia(head: Uint8Array): MediaType | null {
  if (startsWith(head, [0xff, 0xd8, 0xff])) return { kind: 'image', mime: 'image/jpeg' }
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: 'image', mime: 'image/png' }
  if (ascii(head, 0, 6) === 'GIF87a' || ascii(head, 0, 6) === 'GIF89a') return { kind: 'image', mime: 'image/gif' }
  if (ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WEBP') return { kind: 'image', mime: 'image/webp' }
  if (startsWith(head, [0x1a, 0x45, 0xdf, 0xa3])) return { kind: 'video', mime: 'video/webm' }
  if (head.length >= 12 && ascii(head, 4, 8) === 'ftyp') {
    const brand = ascii(head, 8, 12)
    if (HEIC_BRANDS.has(brand)) return { kind: 'image', mime: 'image/heic' }
    if (HEIF_BRANDS.has(brand)) return { kind: 'image', mime: 'image/heif' }
    if (QUICKTIME_BRANDS.has(brand)) return { kind: 'video', mime: 'video/quicktime' }
    if (MP4_BRANDS.has(brand)) return { kind: 'video', mime: 'video/mp4' }
  }
  return null
}

export function photoMime(media: MediaType | null) {
  return PHOTO_TYPES.find((type) => type === media?.mime)
}
