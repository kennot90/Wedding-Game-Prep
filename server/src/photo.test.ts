import sharp from 'sharp'
import { expect, it } from 'vitest'
import { photoSize } from '../../shared/photos'
import { webPhoto } from './photo'

it('matches browser sizing for rotated originals and removes camera metadata at every preset', async () => {
  const original = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#ffaa44' } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer()
  for (const use of ['slideshow', 'clue', 'phone'] as const) {
    const bytes = await webPhoto(original, use).toBuffer()
    const info = await sharp(bytes).metadata()
    expect(info).toMatchObject({ format: 'webp', ...photoSize(2000, 3000, use) })
    expect(info.exif).toBeUndefined()
    expect(photoSize(40, 20, use)).toEqual({ width: 40, height: 20 })
  }
})
