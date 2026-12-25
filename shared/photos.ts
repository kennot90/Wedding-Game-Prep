// The long edge is a ceiling. Keep the original aspect ratio and never enlarge a small photo.
export const PHOTO_PRESETS = {
  slideshow: { edge: 1920, quality: 85 },
  clue: { edge: 1600, quality: 84 },
  phone: { edge: 1080, quality: 72 },
} as const
export type PhotoUse = keyof typeof PHOTO_PRESETS

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const PHOTO_ACCEPT = PHOTO_TYPES.join(',')
export const PHOTO_MAX_BYTES = 30 * 1024 * 1024
export const PHOTO_MAX_PIXELS = 100_000_000

export function photoSize(width: number, height: number, use: PhotoUse) {
  const scale = Math.min(1, PHOTO_PRESETS[use].edge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}
