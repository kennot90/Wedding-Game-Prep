import { z } from 'zod'
import { I18nTextSchema, type I18nText } from './quiz'

// The event's own words, from CONTENT_DIR/event.json: what the big screen says between rounds, and the titles of
// the slideshow albums. Everything is optional, so an empty file (or none) still gives a working screen.

// A plain string is one shared caption. Don't manufacture a second translation that goes stale on edit.
export const EventTextSchema = z
  .union([z.string().trim().min(1), I18nTextSchema.refine((text) => Object.keys(text).length > 0)])
  .transform((text): I18nText => (typeof text === 'string' ? { en: text } : text))

/** The most photos on one slideshow page. */
export const MAX_ALBUM_PHOTOS = 3

const AlbumSettingsSchema = z
  .object({
    title: EventTextSchema.optional(),
    /** Legacy folder grouping, used only when importing albums. */
    perPage: z.number().int().min(1).max(MAX_ALBUM_PHOTOS).default(MAX_ALBUM_PHOTOS),
  })
  .strict()
export type AlbumSettings = z.infer<typeof AlbumSettingsSchema>

export const EventFileSchema = z
  .object({
    /** The occasion, such as "Wedding celebration". */
    title: EventTextSchema.default({
      en: 'Wedding celebration',
      zh: '婚礼庆典',
      es: 'Celebración de la boda',
      my: 'မင်္ဂလာဧည့်ခံပွဲ',
    }),
    /** Who it is for, such as "Alex & Sam". Shown largest on the welcome screen. */
    names: EventTextSchema.optional(),
    date: EventTextSchema.optional(),
    venue: EventTextSchema.optional(),
    /** Keyed by the album's folder name under CONTENT_DIR/slideshow. */
    albums: z.record(z.string(), AlbumSettingsSchema).default({}),
  })
  .strict()
export type EventFile = z.infer<typeof EventFileSchema>

/** Text as it travels to the screen, with optional translations. */
const BothSchema = I18nTextSchema

/** What the big screen shows of the event, sent in /api/config. */
export const EventInfoSchema = z.object({
  title: BothSchema,
  names: BothSchema.nullable(),
  date: BothSchema.nullable(),
  venue: BothSchema.nullable(),
})
export type EventInfo = z.infer<typeof EventInfoSchema>

export function eventInfo(file: EventFile): EventInfo {
  return { title: file.title, names: file.names ?? null, date: file.date ?? null, venue: file.venue ?? null }
}

// ---------- GET /api/slideshow ----------

export const SlideshowPhotoSchema = z.object({
  url: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})
export type SlideshowPhoto = z.infer<typeof SlideshowPhotoSchema>

export const AlbumSchema = z
  .object({
    id: z.string().min(1),
    title: BothSchema.refine((t) => Object.keys(t).length > 0),
    photos: z.array(SlideshowPhotoSchema).max(MAX_ALBUM_PHOTOS),
  })
  .strict()

export type Album = z.infer<typeof AlbumSchema>

/** Albums in folder-name order, each with its photos in file-name order. */
export const SlideshowSchema = z.object({ albums: z.array(AlbumSchema) })
export type Slideshow = z.infer<typeof SlideshowSchema>

/**
 * The title an album without one in event.json gets: its folder name, less any number in front that sets the
 * order ("02-city-lights" → "City lights").
 */
export function titleFromFolder(folder: string): I18nText {
  const words =
    folder
      .replace(/^\d+[\s._-]*/, '')
      .replace(/[_-]+/g, ' ')
      .trim() || folder
  const title = words.charAt(0).toUpperCase() + words.slice(1)
  return { en: title }
}

export const timingLimits = {
  seconds: { min: 4, max: 30 },
  welcomeSeconds: { min: 4, max: 60 },
}
export const defaultTiming = { seconds: 7, welcomeSeconds: 12 }
function seconds({ min, max }: { min: number; max: number }) {
  return z.number().int().min(min).max(max)
}

export const PHOTOS_PER_BREAK = 2
export function breakPhotoMs(breakSeconds: number) {
  // Leave enough time for a crossfade and a short pan, even on a very short break.
  return Math.max(5000, (breakSeconds * 1000) / PHOTOS_PER_BREAK)
}

// One published welcome loop. Revisions let two hosts edit without silently replacing each other's work.
export const PresentationSchema = SlideshowSchema.extend({
  event: EventInfoSchema,
  version: z.string().min(1),
  seconds: seconds(timingLimits.seconds),
  welcomeSeconds: seconds(timingLimits.welcomeSeconds),
})
  .strict()
  .refine((show) => new Set(show.albums.map((a) => a.id)).size === show.albums.length, 'Duplicate album')
export type Presentation = z.infer<typeof PresentationSchema>

// Older saves stored multiple slides in one album. Keep each group's photos and translated
// title together, and give the new albums distinct, stable names and IDs on first load.
const ImportedAlbumSchema = AlbumSchema.extend({
  photos: z.array(SlideshowPhotoSchema),
  perPage: z.number().int().min(1).max(MAX_ALBUM_PHOTOS).optional(),
  slideSizes: z.array(z.number().int().min(1).max(MAX_ALBUM_PHOTOS)).optional(),
}).refine((a) => !a.slideSizes || a.slideSizes.reduce((sum, n) => sum + n, 0) === a.photos.length)

export function importAlbums(albums: z.infer<typeof ImportedAlbumSchema>[]): Album[] {
  const ids = new Set(albums.map((a) => a.id))
  return albums.flatMap(({ id, title, photos, perPage, slideSizes }) => {
    if (!photos.length) return [{ id, title, photos }]
    const count = Math.ceil(photos.length / (perPage ?? MAX_ALBUM_PHOTOS))
    const groups =
      slideSizes ??
      Array.from({ length: count }, (_, i) => Math.floor(photos.length / count) + (i < photos.length % count ? 1 : 0))
    let offset = 0
    return groups.map((size, i) => {
      const group = photos.slice(offset, offset + size)
      offset += size
      if (i === 0) return { id, title, photos: group }
      let key = id + '-slide-' + (i + 1)
      while (ids.has(key)) key += '-'
      ids.add(key)
      const name = Object.fromEntries(Object.entries(title).map(([lang, text]) => [lang, text + ' · ' + (i + 1)]))
      return { id: key, title: name, photos: group }
    })
  })
}

export const StoredPresentationSchema = z
  .object({ albums: z.array(ImportedAlbumSchema) })
  .passthrough()
  .transform((show) => ({ ...show, albums: importAlbums(show.albums) }))
  .pipe(PresentationSchema)
