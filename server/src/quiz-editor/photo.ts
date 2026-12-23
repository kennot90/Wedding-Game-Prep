import { randomBytes } from 'node:crypto'
import { mkdir, rename } from 'node:fs/promises'
import path from 'node:path'
import exifr from 'exifr'
import sharp from 'sharp'
import { z } from 'zod'
import type { LatLng } from '../../../shared/quiz'

export interface CluePhoto {
  file: string
  gps: LatLng | null
  width: number
  height: number
}

/**
 * Same treatment as scripts/prepare-photos.ts: read where the photo was taken, then write a 1600 px WebP
 * with no metadata at all, because a phone photo's GPS would tell a curious guest the answer.
 */
export async function prepareCluePhoto(bytes: Buffer, mediaDir: string): Promise<CluePhoto> {
  const gps = await readGps(bytes)
  await mkdir(mediaDir, { recursive: true })
  const file = `${randomBytes(12).toString('hex')}.webp`
  const destination = path.join(mediaDir, file)
  const temporary = `${destination}.tmp`
  const info = await sharp(bytes, { limitInputPixels: 100_000_000 })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 })
    .toFile(temporary)
  await rename(temporary, destination)
  return { file, gps, width: info.width, height: info.height }
}

const ExifGpsSchema = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })

async function readGps(bytes: Buffer): Promise<LatLng | null> {
  const gps = ExifGpsSchema.safeParse(await exifr.gps(bytes).catch(() => undefined))
  if (!gps.success) return null
  return { lat: Number(gps.data.latitude.toFixed(6)), lng: Number(gps.data.longitude.toFixed(6)) }
}
