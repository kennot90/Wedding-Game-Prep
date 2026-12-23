import { readdir } from 'node:fs/promises'

/** Formats sharp's prebuilt binaries can read. HEIC (the iPhone default) is not one: export those as JPEG. */
const PICTURE = /\.(jpe?g|png|webp)$/i

export const isPicture = (name: string) => !name.startsWith('.') && PICTURE.test(name)

/** IMG_2 before IMG_10, so numbering files or folders sets their order. */
export const natural = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })

async function entries(dir: string) {
  return readdir(dir, { withFileTypes: true }).catch(() => [])
}

/** The album folders, in natural order. A missing slideshow folder means no albums. */
export async function albumFolders(dir: string): Promise<string[]> {
  return (await entries(dir))
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort(natural)
}

/** The pictures directly in one album folder, in natural order. */
export async function picturesIn(dir: string): Promise<string[]> {
  return (await entries(dir))
    .filter((e) => e.isFile() && isPicture(e.name))
    .map((e) => e.name)
    .sort(natural)
}
