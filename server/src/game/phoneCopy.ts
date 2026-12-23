import { access, mkdir, readFile, rename, stat } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

// Clue photos are stored at up to 1600 px for the projector. A phone shows the photo about 350 px wide, or
// full-screen when tapped (1080 px wide on a 3x screen), so it gets a copy about a third of the bytes: 100
// guests opening a photo round at once is a real burst on venue Wi-Fi.
const PHONE_MAX_PX = 1080
const PHONE_QUALITY = 72
const PHOTO = /\.(jpe?g|png|webp)$/i

/**
 * Returns a function giving the phone-sized copy of a photo, made on its first request and kept in
 * `cacheDir`; null for files that are not photos. Requests that arrive while a copy is being made share it.
 */
export function phoneCopies(cacheDir: string): (source: string) => Promise<string | null> {
  const making = new Map<string, Promise<string>>()
  return async (source) => {
    if (!PHOTO.test(source)) return null
    const { mtimeMs, size } = await stat(source)
    // The name follows the original's size and time, so a replaced photo never serves an old copy.
    const copy = path.join(cacheDir, `${path.basename(source)}-${Math.round(mtimeMs)}-${size}.webp`)
    let pending = making.get(copy)
    if (!pending) {
      pending = makeCopy(source, copy)
      making.set(copy, pending)
      pending.catch(() => making.delete(copy))
    }
    return pending
  }
}

async function makeCopy(source: string, copy: string): Promise<string> {
  if (await exists(copy)) return copy
  await mkdir(path.dirname(copy), { recursive: true })
  const temporary = `${copy}.tmp`
  // Read the bytes rather than pass the path: sharp caches decoded files by path, so a photo replaced under
  // the same name would otherwise be copied from the old picture.
  await sharp(await readFile(source), { limitInputPixels: 100_000_000 })
    .rotate()
    .resize({ width: PHONE_MAX_PX, height: PHONE_MAX_PX, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: PHONE_QUALITY })
    .toFile(temporary)
  await rename(temporary, copy)
  return copy
}

const exists = (file: string) =>
  access(file).then(
    () => true,
    () => false,
  )
