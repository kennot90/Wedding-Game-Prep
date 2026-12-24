import { z } from 'zod'
import { I18nTextSchema, type I18nText } from './quiz'

// The event's own words, from CONTENT_DIR/event.json: what the big screen says between rounds, and the titles of
// the slideshow albums. Everything is optional, so an empty file (or none) still gives a working screen.

/** A plain string, or one per language. Chinese falls back to English, so a name need not be typed twice. */
export const EventTextSchema = z
  .union([z.string().trim().min(1), I18nTextSchema.refine((text) => Object.keys(text).length > 0)])
  .transform(
    (text): I18nText =>
      typeof text === 'string' ? { en: text, zh: text } : text.en ? { ...text, zh: text.zh ?? text.en } : text,
  )

/** The most photos on one slideshow page. */
export const PER_PAGE_MAX = 3

const AlbumSettingsSchema = z
  .object({
    title: EventTextSchema.optional(),
    /** Photos per page: 3 suits snapshots, 2 or 1 shows each one larger. */
    perPage: z.number().int().min(1).max(PER_PAGE_MAX).default(PER_PAGE_MAX),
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
    /** The folder name: unique, and stable while the photos change. */
    id: z.string().min(1),
    title: BothSchema,
    perPage: z.number().int().min(1).max(PER_PAGE_MAX),
    photos: z.array(SlideshowPhotoSchema),
    /** Explicit slide boundaries. Without these, balance the photos automatically. */
    slideSizes: z.array(z.number().int().min(1).max(PER_PAGE_MAX)).optional(),
  })
  .refine((a) => !a.slideSizes || a.slideSizes.reduce((sum, n) => sum + n, 0) === a.photos.length, {
    path: ['slideSizes'],
    message: 'Every photo must appear on exactly one slide',
  })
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
  return { en: title, zh: title }
}

// One published welcome loop. Revisions let two hosts edit without silently replacing each other's work.
export const PresentationSchema = SlideshowSchema.extend({
  event: EventInfoSchema,
  version: z.string().min(1),
  seconds: z.number().int().min(4).max(30),
  welcomeSeconds: z.number().int().min(4).max(60),
})
  .strict()
  .refine((show) => new Set(show.albums.map((a) => a.id)).size === show.albums.length, 'Duplicate album')
export type Presentation = z.infer<typeof PresentationSchema>
export const defaultTiming = { seconds: 7, welcomeSeconds: 12 }
