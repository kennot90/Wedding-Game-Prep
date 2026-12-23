// Turns the host's original clue photos into game-ready copies.
// Usage: npx tsx scripts/prepare-photos.ts
//
// Reads every photo in content/photos/ (originals, never served), and for each one:
//   - writes content/media/<name>.webp: max 1600 px, with ALL metadata removed. A phone photo's GPS
//     would otherwise tell a curious guest the answer before the reveal.
//   - reports where it was taken, from its GPS, so the quiz answer can be copied into content/quiz.json.

import { mkdir, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import exifr from 'exifr'
import sharp from 'sharp'

const ROOT = path.resolve(import.meta.dirname, '..')
const ORIGINALS = path.join(ROOT, 'content', 'photos')
const OUTPUT = path.join(ROOT, 'content', 'media')
const PHOTO = /\.(jpe?g|png|webp|heic|heif|tiff?)$/i

interface PreparedPhoto {
  original: string
  mediaSrc: string
  width: number
  height: number
  kilobytes: number
  gps: { lat: number; lng: number } | null
}

async function prepare(file: string): Promise<PreparedPhoto> {
  const input = path.join(ORIGINALS, file)
  const name = `${path
    .parse(file)
    .name.replace(/[^a-z0-9-]+/gi, '-')
    .toLowerCase()}.webp`
  const gps = await exifr.gps(input).catch(() => undefined)
  const info = await sharp(input, { limitInputPixels: 100_000_000 })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 })
    .toFile(path.join(OUTPUT, name))
  return {
    original: file,
    mediaSrc: `/media/quiz/${name}`,
    width: info.width,
    height: info.height,
    kilobytes: Math.round(info.size / 1024),
    gps: gps ? { lat: Number(gps.latitude.toFixed(6)), lng: Number(gps.longitude.toFixed(6)) } : null,
  }
}

async function main() {
  await mkdir(ORIGINALS, { recursive: true })
  await mkdir(OUTPUT, { recursive: true })
  const files = (await readdir(ORIGINALS)).filter((f) => PHOTO.test(f)).sort()
  if (files.length === 0) {
    console.info(`No photos found. Put the original clue photos in ${ORIGINALS} and run again.`)
    return
  }
  const prepared: PreparedPhoto[] = []
  for (const file of files) {
    try {
      prepared.push(await prepare(file))
    } catch (error) {
      console.error(`Skipped ${file}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  for (const p of prepared) {
    const where = p.gps
      ? `answer: { "lat": ${p.gps.lat}, "lng": ${p.gps.lng} }`
      : 'no GPS in photo, type the answer by hand'
    console.info(`${p.original} → ${p.mediaSrc} (${p.width}x${p.height}, ${p.kilobytes} KB), ${where}`)
  }
  await writeFile(path.join(ROOT, 'content', 'photo-locations.json'), JSON.stringify(prepared, null, 2) + '\n')
  console.info('\nSaved content/photo-locations.json. Use each mediaSrc and answer in content/quiz.json.')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
