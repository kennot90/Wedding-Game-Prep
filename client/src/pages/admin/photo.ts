import { PHOTO_MAX_BYTES, PHOTO_MAX_PIXELS, PHOTO_PRESETS, photoSize, type PhotoUse } from '../../../../shared/photos'
import { photoMime, sniffMedia } from '../../../../shared/sniff'

export const photoLimits = `JPEG, PNG or WebP · up to ${PHOTO_MAX_BYTES / 1024 ** 2} MB and ${PHOTO_MAX_PIXELS / 1e6} megapixels per photo`

/** The caller owns the preview URL. Keep original bytes for map clues that need GPS. */
export async function readPhoto(file: File) {
  if (file.size > PHOTO_MAX_BYTES) throw new Error(`Choose a smaller photo. ${photoLimits}.`)
  const type = photoMime(sniffMedia(new Uint8Array(await file.slice(0, 64).arrayBuffer())))
  if (!type) throw new Error('Choose a JPEG, PNG or WebP. Export iPhone HEIC photos as JPEG first.')
  const original = file.type === type ? file : new File([file], file.name, { type })
  const url = URL.createObjectURL(original)
  const image = new Image()
  image.src = url
  try {
    await image.decode()
  } catch {
    URL.revokeObjectURL(url)
    throw new Error('This photo could not be read. Try exporting it as JPEG.')
  }
  const { naturalWidth: width, naturalHeight: height } = image
  if (width * height > PHOTO_MAX_PIXELS) {
    URL.revokeObjectURL(url)
    throw new Error(`Reduce the resolution to ${PHOTO_MAX_PIXELS / 1e6} megapixels or less.`)
  }
  return { original, image, url, width, height }
}

/** Browser copies contain just the rendered pixels. The live server encodes uploads independently. */
export async function convertPhoto(file: File, use: PhotoUse) {
  const photo = await readPhoto(file)
  try {
    const canvas = document.createElement('canvas')
    const size = photoSize(photo.width, photo.height, use)
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('This browser could not prepare the photo. Try a smaller photo.')
    context.drawImage(photo.image, 0, 0, size.width, size.height)
    const copy = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', PHOTO_PRESETS[use].quality / 100),
    )
    // Browsers without a WebP encoder return a PNG instead.
    if (!copy || (copy.type !== 'image/webp' && copy.type !== 'image/png'))
      throw new Error('Could not save this photo. Try a smaller image.')
    return { copy, size, width: photo.width, height: photo.height }
  } finally {
    URL.revokeObjectURL(photo.url)
  }
}
