import { useState } from 'react'
import { PHOTO_ACCEPT, PHOTO_PRESETS } from '../../../../../shared/photos'
import type { AdminToken } from '../../../../../shared/protocol'
import type { Media } from '../../../../../shared/quiz'
import { uploadCluePhoto, useAdminImage } from './api'
import { q } from './strings'

export interface UploadedPhoto {
  src: string
  gps: { lat: number; lng: number } | null
}

interface Props {
  media: Media | undefined
  token: AdminToken
  disabled: boolean
  hint: string
  onUploaded: (photo: UploadedPhoto) => void
  onRemove: () => void
}

/** Upload, preview, replace or remove the clue photo of any round. */
export function CluePhotoField({ media, token, disabled, hint, onUploaded, onRemove }: Props) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const upload = async (file: File) => {
    setUploading(true)
    setError(null)
    const photo = await uploadCluePhoto(token, file)
    setUploading(false)
    if (!photo.ok) return setError(photo.text)
    onUploaded({ src: photo.src, gps: photo.gps })
  }

  return (
    <fieldset className="qe-field">
      <legend className="qe-field__label">{q.photo}</legend>
      <div className="qe-photo">
        <PhotoPreview src={media?.type === 'image' ? media.src : null} token={token} />
        <div className="qe-photo__actions">
          {media?.type === 'video' && <p className="admin-small">{q.videoKept}</p>}
          <label
            className={`admin-btn admin-btn--outline admin-btn--small${disabled || uploading ? ' is-disabled' : ''}`}
          >
            {uploading ? q.uploading : media ? q.replacePhoto : q.uploadPhoto}
            <input
              type="file"
              accept={PHOTO_ACCEPT}
              className="admin-sr"
              disabled={disabled || uploading}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void upload(file)
              }}
            />
          </label>
          {media && (
            <button
              type="button"
              className="admin-btn admin-btn--quiet"
              disabled={disabled}
              onClick={() => {
                setError(null)
                onRemove()
              }}
            >
              {q.removePhoto}
            </button>
          )}
          <p className="admin-small admin-muted">
            {hint} Up to {PHOTO_PRESETS.clue.edge} px. <a href="#photos">Check photos first</a>
          </p>
          {error && <p className="admin-alert admin-alert--error">{error}</p>}
        </div>
      </div>
    </fieldset>
  )
}

export function PhotoPreview({ src, token }: { src: string | null; token: AdminToken }) {
  const image = useAdminImage(src, token)
  if (!image) return <div className="qe-photo__frame qe-thumb--empty">{q.noPhoto}</div>
  if (image.status === 'ready') return <img className="qe-photo__frame" src={image.url} alt={q.photoAlt} />
  return <div className="qe-photo__frame">{image.status === 'loading' ? q.loadingPhoto : q.photoMissing}</div>
}
