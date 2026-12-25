import { useEffect, useState } from 'react'
import { PHOTO_ACCEPT, PHOTO_PRESETS, type PhotoUse } from '../../../../shared/photos'
import { convertPhoto, photoLimits } from './photo'
import './photo-tools.css'

const presets = [
  { option: 'slideshow', label: 'Slideshow' },
  { option: 'clue', label: 'Quiz clue' },
  { option: 'phone', label: 'Guest phone' },
] as const
const bytes = (n: number) =>
  n < 1024 ? n + ' B' : n < 1024 ** 2 ? (n / 1024).toFixed(1) + ' KB' : (n / 1024 ** 2).toFixed(2) + ' MB'
type Result = { name: string } & (
  | { ready: false; error: string }
  | { ready: true; url: string; format: 'WebP' | 'PNG'; original: string; converted: string }
)

export function PhotoTools() {
  const [use, setUse] = useState<PhotoUse>('slideshow')
  const [files, setFiles] = useState<File[]>([])
  const [results, setResults] = useState<Result[]>([])
  const [over, setOver] = useState(false)

  useEffect(() => {
    let cancelled = false
    const urls: string[] = []
    // Decode large originals in sequence so a batch never needs every full-resolution image in memory.
    async function run() {
      setResults([])
      for (const file of files) {
        if (cancelled) return
        try {
          const { width, height, copy, size } = await convertPhoto(file, use)
          if (cancelled) return
          const format = copy.type === 'image/webp' ? 'WebP' : 'PNG'
          const url = URL.createObjectURL(copy)
          urls.push(url)
          const original = `${width} × ${height} px · ${bytes(file.size)}`
          const converted = `${size.width} × ${size.height} px · ${bytes(copy.size)}`
          setResults((done) => [...done, { ready: true, name: file.name, url, format, original, converted }])
        } catch (error) {
          if (cancelled) return
          const message = error instanceof Error ? error.message : 'Could not prepare this photo.'
          setResults((done) => [...done, { ready: false, name: file.name, error: message }])
        }
      }
    }
    void run()
    return () => {
      cancelled = true
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [files, use])

  const ready = results.filter((r) => r.ready).length
  const failed = results.length - ready
  return (
    <main className="photo-tools">
      <section className="admin-card">
        <h2 className="admin-card__title">Check &amp; convert photos</h2>
        <p>
          Check photos on this device without changing the originals. Your live site automatically converts uploads to
          WebP.
        </p>
        <fieldset>
          <legend>Where will you use the photo?</legend>
          <div className="photo-presets">
            {presets.map(({ option, label }) => {
              return (
                <button key={option} type="button" aria-pressed={option === use} onClick={() => setUse(option)}>
                  <strong>{label}</strong>
                  <span>{PHOTO_PRESETS[option].edge} px</span>
                </button>
              )
            })}
          </div>
        </fieldset>
        <p className="admin-muted">
          The longest side fits within {PHOTO_PRESETS[use].edge} px. Smaller photos keep their size. No cropping or
          stretching.
        </p>
        <label
          className="photo-drop"
          data-compact={files.length > 0}
          data-over={over}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            if (e.dataTransfer.files.length) setFiles(Array.from(e.dataTransfer.files))
          }}
        >
          <input
            className="admin-sr"
            type="file"
            multiple
            accept={PHOTO_ACCEPT}
            aria-label="Choose photos"
            onChange={(e) => {
              if (e.target.files?.length) setFiles(Array.from(e.target.files))
              e.target.value = ''
            }}
          />
          <span className="admin-btn admin-btn--primary">
            {files.length ? 'Choose different photos' : 'Choose photos'}
          </span>
          {!files.length && (
            <>
              <strong>or drop them here</strong>
              <span className="admin-muted">{photoLimits}</span>
            </>
          )}
        </label>
        <p className="admin-small">
          Copies omit GPS and camera details. For automatic map pins, add the original in <a href="#quiz">Quiz</a>. Use{' '}
          <a href="#slideshow">Slideshow</a> to add photos to a slide.
        </p>
      </section>
      {files.length > 0 && (
        <section className="admin-card photo-results">
          <header>
            <h3 role="status">
              {results.length < files.length
                ? `Preparing ${results.length + 1} of ${files.length}…`
                : `${ready} ready${failed ? ' · ' + failed + ' skipped' : ''}`}
            </h3>
            <button type="button" className="admin-btn admin-btn--quiet admin-btn--small" onClick={() => setFiles([])}>
              Clear all
            </button>
          </header>
          {results.some((r) => r.ready && r.format === 'PNG') && (
            <p className="admin-small">This browser saves PNG copies instead of WebP. PNG files may be larger.</p>
          )}
          {results.map((result, i) => (
            <article key={i}>
              {result.ready ? (
                <>
                  <img src={result.url} alt="" />
                  <div>
                    <strong>{result.name}</strong>
                    <p className="admin-muted">Original · {result.original}</p>
                    <p>
                      {result.format} · {result.converted}
                    </p>
                  </div>
                  <a
                    className="admin-btn admin-btn--outline admin-btn--small"
                    href={result.url}
                    download={result.name.replace(/\.[^.]+$/, '') + '-' + use + '.' + result.format.toLowerCase()}
                  >
                    Save {result.format}
                  </a>
                </>
              ) : (
                <div role="alert">
                  <strong>{result.name}</strong>
                  <p>{result.error}</p>
                </div>
              )}
            </article>
          ))}
        </section>
      )}
    </main>
  )
}
