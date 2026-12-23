import { useEffect, useState } from 'react'
import { z } from 'zod'
import type { AdminToken } from '../../../../../shared/protocol'
import { LatLngSchema, QuizSchema, type LatLng, type Quiz } from '../../../../../shared/quiz'
import { describeProblem, splitPath, type QuizProblem } from './draft'
import { q } from './strings'

// The quiz editor's calls to /api/admin/quiz. Responses are parsed here, at the boundary.

const RefusalSchema = z.object({
  ok: z.literal(false),
  error: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
})
const QuizResponseSchema = z.object({
  ok: z.literal(true),
  quiz: QuizSchema,
  version: z.string().min(1),
  editable: z.boolean(),
})
const SavedSchema = z.object({ ok: z.literal(true), quiz: QuizSchema, version: z.string().min(1) })
const PhotoSchema = z.object({
  ok: z.literal(true),
  src: z.string().min(1),
  gps: LatLngSchema.nullable(),
  width: z.number(),
  height: z.number(),
})

export type Loaded = { ok: true; quiz: Quiz; version: string } | { ok: false; text: string }
export type Saved =
  | { ok: true; quiz: Quiz; version: string }
  | { ok: false; changedElsewhere: boolean; text: string; problems: QuizProblem[] }
export type Photo = { ok: true; src: string; gps: LatLng | null } | { ok: false; text: string }

const ERROR_TEXT: Record<string, string> = {
  unauthorized: q.errUnauthorized,
  'not-in-lobby': q.errNotInLobby,
  'changed-elsewhere': q.conflictTitle,
  'invalid-quiz': q.errInvalid,
  'too-large': q.errTooLarge,
  'wrong-type': q.errWrongType,
  heic: q.errHeic,
  unreadable: q.errUnreadable,
  server: q.errSaveFailed,
}

async function refusal(res: Response): Promise<{ error: string; text: string; problems: QuizProblem[] }> {
  const body = RefusalSchema.safeParse(await res.json().catch(() => null))
  if (!body.success) return { error: 'server', text: `${q.errServer} (${res.status})`, problems: [] }
  return {
    error: body.data.error,
    text: ERROR_TEXT[body.data.error] ?? `${q.errServer} (${body.data.error})`,
    problems: (body.data.issues ?? []).map((i) => describeProblem(splitPath(i.path), i.message)),
  }
}

export async function loadQuiz(token: AdminToken): Promise<Loaded> {
  if (import.meta.env.MODE === 'pages') return (await import('../../../demo/room')).readQuiz()
  try {
    const res = await fetch('/api/admin/quiz', { headers: { 'x-admin-token': token } })
    if (!res.ok) return { ok: false, text: (await refusal(res)).text }
    const { quiz, version } = QuizResponseSchema.parse(await res.json())
    return { ok: true, quiz, version }
  } catch {
    return { ok: false, text: q.errOffline }
  }
}

/** `basedOn` is the version this copy started from; null replaces whatever is saved. */
export async function saveQuiz(token: AdminToken, quiz: Quiz, basedOn: string | null): Promise<Saved> {
  if (import.meta.env.MODE === 'pages')
    return (
      (await import('../../../demo/room')).writeQuiz(quiz) ?? {
        ok: false,
        changedElsewhere: false,
        text: q.errNotInLobby,
        problems: [],
      }
    )
  try {
    const res = await fetch('/api/admin/quiz', {
      method: 'PUT',
      headers: {
        'x-admin-token': token,
        'content-type': 'application/json',
        ...(basedOn === null ? {} : { 'if-match': basedOn }),
      },
      body: JSON.stringify(quiz),
    })
    if (!res.ok) {
      const { error, text, problems } = await refusal(res)
      return { ok: false, changedElsewhere: error === 'changed-elsewhere', text, problems }
    }
    const { quiz: saved, version } = SavedSchema.parse(await res.json())
    return { ok: true, quiz: saved, version }
  } catch {
    return { ok: false, changedElsewhere: false, text: q.errOffline, problems: [] }
  }
}

export async function uploadCluePhoto(token: AdminToken, file: File): Promise<Photo> {
  if (import.meta.env.MODE === 'pages') {
    if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type)) return { ok: false, text: q.errWrongType }
    if (file.size > 30 * 1024 * 1024) return { ok: false, text: q.errTooLarge }
    const src = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = src
      await image.decode()
      return { ok: true, src, gps: null }
    } catch {
      URL.revokeObjectURL(src)
      return { ok: false, text: q.errUnreadable }
    }
  }
  const form = new FormData()
  form.append('file', file)
  try {
    const res = await fetch('/api/admin/quiz/photos', {
      method: 'POST',
      headers: { 'x-admin-token': token },
      body: form,
    })
    if (!res.ok) return { ok: false, text: (await refusal(res)).text }
    const photo = PhotoSchema.parse(await res.json())
    return { ok: true, src: photo.src, gps: photo.gps }
  } catch {
    return { ok: false, text: q.errOffline }
  }
}

export type AdminImage = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'failed' }

/**
 * Clue photos are private until their round starts, and an <img> cannot send the x-admin-token header,
 * so the host's preview fetches the file with the header and shows it from a blob URL. No token in URLs.
 */
export function useAdminImage(src: string | null, token: AdminToken): AdminImage | null {
  const [image, setImage] = useState<AdminImage | null>(null)
  useEffect(() => {
    if (!src) {
      setImage(null)
      return
    }
    if (import.meta.env.MODE === 'pages') {
      setImage(src.startsWith('blob:') ? { status: 'ready', url: src } : { status: 'failed' })
      return
    }
    setImage({ status: 'loading' })
    let url: string | null = null
    let live = true
    fetch(src, { headers: { 'x-admin-token': token } })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .then((blob) => {
        if (!live) return
        url = URL.createObjectURL(blob)
        setImage({ status: 'ready', url })
      })
      .catch(() => live && setImage({ status: 'failed' }))
    return () => {
      live = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [src, token])
  return image
}
