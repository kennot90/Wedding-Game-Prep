import {
  SlideshowPhotoSchema,
  PresentationSchema,
  SlideshowSchema,
  type Presentation,
} from '../../../../../shared/event'
import type { AdminToken } from '../../../../../shared/protocol'

const endpoint = '/api/admin/slideshow'
const headers = (token: AdminToken) => ({ 'x-admin-token': token })

export async function originalAlbums(token: AdminToken) {
  const response = await fetch(endpoint + '/originals', { headers: headers(token) })
  if (!response.ok) throw new Error('Could not load the original albums. Check your connection and host login.')
  return SlideshowSchema.parse(await response.json()).albums
}

export async function publish(
  token: AdminToken,
  draft: Presentation,
  files: Map<string, File>,
  status: (message: string) => void,
) {
  const show = PresentationSchema.parse(draft)
  const pending = show.albums.flatMap((a) => a.photos).filter((p) => files.has(p.url))
  for (const [i, photo] of pending.entries()) {
    status(`Preparing photo ${i + 1} of ${pending.length}…`)
    const response = await fetch(endpoint + '/photos', {
      method: 'POST',
      headers: headers(token),
      body: files.get(photo.url),
    })
    if (!response.ok)
      throw new Error(
        response.status === 401
          ? 'Sign in again to save.'
          : 'Could not upload a photo. Check your connection and try again.',
      )
    Object.assign(photo, SlideshowPhotoSchema.parse(await response.json()))
  }
  const response = await fetch(endpoint, {
    method: 'PUT',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(show),
  })
  if (response.status === 409)
    throw new Error('Another host saved changes. Reload the saved slideshow before editing again.')
  if (!response.ok) throw new Error('Could not save. Check your connection and host login.')
  return PresentationSchema.parse(await response.json())
}
