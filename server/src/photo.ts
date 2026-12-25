import sharp from 'sharp'
import { PHOTO_MAX_PIXELS, PHOTO_PRESETS, type PhotoUse } from '../../shared/photos'

// Sharp rotates from EXIF before resizing. Its default output strips GPS and other metadata.
export function webPhoto(source: string | Buffer, use: PhotoUse) {
  const { edge, quality } = PHOTO_PRESETS[use]
  return sharp(source, { limitInputPixels: PHOTO_MAX_PIXELS })
    .rotate()
    .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
    .webp({ quality })
}
