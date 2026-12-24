import { useEffect, useMemo, useRef, useState } from 'react'
import type { Album, Presentation, SlideshowPhoto } from '../../../../../shared/event'
import type { AdminSnapshot, AdminToken } from '../../../../../shared/protocol'
import { defaultLanguages, type I18nText } from '../../../../../shared/quiz'
import { pick } from '../../../../../shared/i18n'
import { QuizLanguages } from '../../../lang'
import { automaticSizes, pagesOf, resizeSlide } from '../../screen/polaroids'
import { Welcome, SlidePreview } from '../../screen/Welcome'
import { DISPLAY_FONTS } from '../../screen/ScreenPage'
import { loadPresentation, screenContent } from '../../screen/useScreenContent'
import { ConfirmDialog } from '../ConfirmDialog'
import { localPhoto, originalAlbums, publish } from './photos'
import './slideshow.css'

export type DemoSlides = { joinUrl: string; sample: Presentation; save: (show: Presentation) => void }
type Props = { active: boolean; token: AdminToken; demo?: DemoSlides; snapshot: AdminSnapshot }
const move = <T,>(items: T[], from: number, to: number) => {
  const next = [...items]
  if (from >= 0 && from < next.length && to >= 0 && to < next.length) next.splice(to, 0, ...next.splice(from, 1))
  return next
}
const newAlbum = (name: string): Album => ({
  id: 'album-' + crypto.getRandomValues(new Uint32Array(3)).join('-'),
  title: { en: name },
  perPage: 3,
  photos: [],
})
const total = (show: Presentation) => show.albums.reduce((sum, a) => sum + a.photos.length, 0)
const small = 'admin-btn admin-btn--small admin-btn--outline'
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Please try again.')

export function SlideshowEditor({ active, token, demo, snapshot }: Props) {
  const [saved, setSaved] = useState<Presentation | null>(demo?.sample ?? null)
  const [draft, setDraft] = useState(saved)
  const [index, select] = useState(0)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [confirm, setConfirm] = useState<{ title: string; body: string; ok: string; run: () => void } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const replace = useRef<number | null>(null)
  const files = useRef(new Map<string, File>())
  const [attempt, retry] = useState(0)
  const dirty = draft !== saved
  useEffect(() => {
    if (!active) {
      setPreview(null)
      setConfirm(null)
    }
  }, [active])
  useEffect(() => {
    if (!active || saved || demo) return
    let live = true
    setError('')
    loadPresentation()
      .then((show) => {
        if (live && show) {
          setSaved(show)
          setDraft(show)
        }
      })
      .catch(() => {
        if (live) setError('Could not load the slideshow.')
      })
    return () => {
      live = false
    }
  }, [active, saved, attempt, demo])
  useEffect(() => {
    const urls = files.current
    return () => {
      for (const url of urls.keys()) URL.revokeObjectURL(url)
    }
  }, [])
  useEffect(() => {
    const used = new Set(
      [draft, saved].flatMap((show) => show?.albums.flatMap((a) => a.photos.map((p) => p.url)) ?? []),
    )
    for (const url of files.current.keys())
      if (!used.has(url)) {
        URL.revokeObjectURL(url)
        files.current.delete(url)
      }
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [draft, saved, dirty])
  if (!draft || !saved)
    return (
      <main className="qe-page">
        {error ? (
          <p role="alert">
            {error}{' '}
            <button className={small} onClick={() => retry(attempt + 1)}>
              Retry
            </button>
          </p>
        ) : (
          'Loading slideshow…'
        )}
      </main>
    )
  const languages = snapshot.languages ?? defaultLanguages
  const text = (value: I18nText | null) => (value ? pick(languages[0], value) : '')
  const album = draft.albums[index]
  const slides = album
    ? pagesOf(
        album.photos.map((photo, i) => ({ photo, i })),
        album.perPage,
        album.slideSizes,
      )
    : []
  const sizes = slides.map((slide) => slide.length)
  const update = (patch: Partial<Presentation>) => {
    setDraft({ ...draft, ...patch })
    setNotice('')
    setError('')
  }
  const edit = (patch: Partial<Album>) =>
    update({ albums: draft.albums.map((a, i) => (i === index ? { ...a, ...patch } : a)) })
  const choose = (at: number | null) => {
    replace.current = at
    if (input.current) {
      input.current.multiple = at === null
      input.current.click()
    }
  }
  const add = async (list: File[], at: number | null) => {
    if (!list.length || busy) return
    const photos: SlideshowPhoto[] = []
    const problems: string[] = []
    for (const [i, file] of list.entries()) {
      setBusy(`Reading photo ${i + 1} of ${list.length}…`)
      try {
        const photo = await localPhoto(file)
        files.current.set(photo.url, file)
        photos.push(photo)
      } catch (e) {
        problems.push(file.name + ' — ' + errorText(e))
      }
    }
    if (photos.length) {
      if (!album) {
        update({ albums: [{ ...newAlbum('Our story'), photos }] })
        select(0)
      } else {
        const next = [...album.photos]
        if (at === null) next.push(...photos)
        else next.splice(at, 1, photos[0])
        const slideSizes =
          album.slideSizes && at === null
            ? [...album.slideSizes, ...automaticSizes(photos.length, album.perPage)]
            : album.slideSizes
        edit({ photos: next, slideSizes })
      }
    }
    setBusy('')
    setError(problems.length ? problems[0] + (problems.length > 1 ? ` (+${problems.length - 1} more)` : '') : '')
  }
  const restore = async () => {
    setBusy('Loading albums…')
    try {
      const albums = demo ? demo.sample.albums : await originalAlbums(token)
      if (!albums.length) throw new Error('No original albums are available on this server.')
      update({ albums })
      select(0)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }
  const save = async () => {
    setBusy('Saving…')
    setError('')
    setNotice('')
    try {
      const next = demo
        ? { ...draft, version: String(Date.now()) }
        : await publish(token, draft, files.current, setBusy)
      demo?.save(next)
      setSaved(next)
      setDraft(next)
      setNotice(demo ? 'Saved in this tab. Choose Big screen to watch.' : 'Saved. The projector updates automatically.')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy('')
    }
  }
  const valid =
    draft.albums.every((a) => text(a.title).trim()) &&
    Object.values(draft.event).every((value) => !value || text(value).trim())
  const reorder = (to: number) => {
    update({ albums: move(draft.albums, index, to) })
    select(to)
  }
  const sample =
    draft.albums.every((a) => a.photos.every((p) => !p.url.startsWith('blob:'))) &&
    draft.albums.length === 2 &&
    draft.albums[0].id === '01-places' &&
    draft.albums[1].id === '02-city-lights'
  const reset = () =>
    setConfirm({
      title: demo ? 'Restore sample photos?' : 'Restore original albums?',
      body: 'This replaces the albums in your draft. Your wedding details stay the same. Save to apply the change.',
      ok: 'Restore albums',
      run: () => void restore(),
    })
  return (
    <main
      className="show-editor"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        if (!e.defaultPrevented) {
          e.preventDefault()
          void add(Array.from(e.dataTransfer.files), null)
        }
      }}
    >
      <div className="show-header">
        <div>
          <h2>Slideshow</h2>
          <p className="admin-muted">
            {demo
              ? 'Photos stay in this tab. Refreshing clears your changes.'
              : 'Save to update the welcome screen and photo breaks for everyone with the link.'}
          </p>
        </div>
        <div className="show-row">
          <button className="admin-btn admin-btn--outline" disabled={!!busy} onClick={() => setPreview('welcome')}>
            Preview
          </button>
          <button
            className="admin-btn admin-btn--primary"
            disabled={!!busy || !dirty || !valid}
            onClick={() => void save()}
          >
            Save slideshow
          </button>
        </div>
      </div>
      <div aria-live="polite" className="show-status">
        {busy ||
          (!valid
            ? 'Enter an occasion and an album name. Clear any fields that contain only spaces.'
            : dirty
              ? 'Unsaved changes'
              : notice)}
      </div>
      {error && (
        <p className="admin-alert admin-alert--error" role="alert">
          {error}
          {!demo && (
            <button
              className={small}
              onClick={() =>
                setConfirm({
                  title: 'Reload saved slideshow?',
                  body: 'This discards your unsaved slideshow edits and loads the latest saved version.',
                  ok: 'Reload slideshow',
                  run: () => {
                    setDraft(null)
                    setSaved(null)
                    select(0)
                    setNotice('')
                  },
                })
              }
            >
              Reload saved slideshow
            </button>
          )}
        </p>
      )}
      <fieldset className="show-layout" disabled={!!busy}>
        <section className="admin-card show-albums">
          <div className="show-between">
            <h3>
              Albums <span className="admin-muted">· {total(draft)} photos</span>
            </h3>
            <button
              className={small}
              onClick={() => {
                update({ albums: [...draft.albums, newAlbum('Album ' + (draft.albums.length + 1))] })
                select(draft.albums.length)
              }}
            >
              + Add album
            </button>
          </div>
          <div className="show-tabs">
            {draft.albums.map((a, i) => (
              <button
                key={a.id}
                aria-pressed={i === index}
                onClick={() => select(i)}
                draggable={!busy}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('application/x-wedding-album', String(i))
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const from = e.dataTransfer.getData('application/x-wedding-album')
                  if (!from || busy) return
                  e.preventDefault()
                  update({ albums: move(draft.albums, Number(from), i) })
                  select(i)
                }}
              >
                {text(a.title) || 'Untitled'} <span>({a.photos.length})</span>
              </button>
            ))}
          </div>
          {album && (
            <div className="show-fields">
              <label>
                Album name
                <input
                  className="admin-input"
                  maxLength={55}
                  value={text(album.title)}
                  onChange={(e) => edit({ title: { en: e.target.value } })}
                />
              </label>
              <label>
                Photos per slide
                <select
                  className="admin-input"
                  value={album.slideSizes ? 'custom' : album.perPage}
                  onChange={(e) => edit({ perPage: Number(e.target.value), slideSizes: undefined })}
                >
                  {album.slideSizes && (
                    <option value="custom" disabled>
                      Custom
                    </option>
                  )}
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? '1 per slide' : 'Up to ' + n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <input
            hidden
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            aria-label="Slideshow photos"
            onChange={(e) => {
              const list = Array.from(e.target.files ?? [])
              e.target.value = ''
              void add(list, replace.current)
            }}
          />
          <button
            className={'show-drop' + (over === -1 ? ' is-over' : '')}
            onClick={() => choose(null)}
            onDragOver={(e) => {
              e.preventDefault()
              if (e.dataTransfer.types.includes('Files')) setOver(-1)
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault()
              setOver(null)
              void add(Array.from(e.dataTransfer.files), null)
            }}
          >
            <strong>+ Add photos</strong> or drop them here<span>JPEG, PNG or WebP · up to 30 MB each</span>
          </button>
          {sample && (
            <div className="show-between show-samples">
              <span>Ready to replace both sample albums?</span>
              <button
                className={small}
                onClick={() =>
                  setConfirm({
                    title: 'Start with your photos?',
                    body: 'Both albums will be replaced with one empty album. You can undo this before saving.',
                    ok: 'Start fresh',
                    run: () => {
                      select(0)
                      update({ albums: [newAlbum('Our story')] })
                    },
                  })
                }
              >
                Start with my photos
              </button>
            </div>
          )}
          {album && (
            <>
              {slides.length > 0 && (
                <div className="show-plan">
                  <div className="show-between">
                    <strong aria-live="polite">
                      {slides.length} {slides.length === 1 ? 'slide' : 'slides'} · {album.photos.length}{' '}
                      {album.photos.length === 1 ? 'photo' : 'photos'}
                    </strong>
                    {album.slideSizes ? (
                      <button className={small} onClick={() => edit({ slideSizes: undefined })}>
                        Reset to auto
                      </button>
                    ) : (
                      <span>Auto · up to {album.perPage} per slide</span>
                    )}
                  </div>
                  <p className="admin-small admin-muted">
                    Choose how many photos go on each slide. Drag photos between slides or use the arrows. The first
                    photo in the first album is your welcome background.
                  </p>
                </div>
              )}
              {slides.map((slide, page) => {
                return (
                  <section className="show-slide" key={page} aria-label={'Slide ' + (page + 1)}>
                    <header className="show-slide-head">
                      <h4>
                        Slide {page + 1}{' '}
                        <span>
                          · {slide.length} {slide.length === 1 ? 'photo' : 'photos'}
                        </span>
                      </h4>
                      <div role="group" aria-label={'Photos on slide ' + (page + 1)} className="show-count">
                        {[1, 2, 3].map((n) => (
                          <button
                            key={n}
                            aria-label={n + (n === 1 ? ' photo' : ' photos')}
                            disabled={n > album.photos.length}
                            aria-pressed={slide.length === n}
                            onClick={() => {
                              if (n !== slide.length) edit({ slideSizes: resizeSlide(sizes, page, n) })
                            }}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                      <button
                        className="show-look"
                        aria-label={'Preview slide ' + (page + 1)}
                        onClick={() => setPreview('slide:' + index + ':' + page)}
                      >
                        Preview
                      </button>
                    </header>
                    <div className="show-grid">
                      {slide.map(({ photo, i }) => {
                        const shift = (from: number, to: number) => edit({ photos: move(album.photos, from, to) })
                        return (
                          <div
                            className={'show-photo' + (over === i ? ' is-over' : '')}
                            key={photo.url}
                            draggable={!busy}
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = 'move'
                              e.dataTransfer.setData('application/x-wedding-photo', String(i))
                            }}
                            onDragEnd={() => setOver(null)}
                            onDragOver={(e) => {
                              e.preventDefault()
                              if (e.dataTransfer.types.includes('application/x-wedding-photo')) setOver(i)
                            }}
                            onDragLeave={() => setOver(null)}
                            onDrop={(e) => {
                              e.preventDefault()
                              setOver(null)
                              const from = e.dataTransfer.getData('application/x-wedding-photo')
                              if (from && !busy) shift(Number(from), i)
                              else void add(Array.from(e.dataTransfer.files), null)
                            }}
                          >
                            <img src={photo.url} draggable={false} alt={'Photo ' + (i + 1)} />
                            <span className="show-number">{i + 1}</span>
                            <div className="show-photo-buttons">
                              <button
                                aria-label={'Move photo ' + (i + 1) + ' earlier'}
                                disabled={!i}
                                onClick={() => shift(i, i - 1)}
                              >
                                ←
                              </button>
                              <button
                                aria-label={'Move photo ' + (i + 1) + ' later'}
                                disabled={i === album.photos.length - 1}
                                onClick={() => shift(i, i + 1)}
                              >
                                →
                              </button>
                              <button aria-label={'Replace photo ' + (i + 1)} onClick={() => choose(i)}>
                                Replace
                              </button>
                              <button
                                aria-label={'Remove photo ' + (i + 1)}
                                onClick={() =>
                                  edit({
                                    photos: album.photos.filter((_, j) => i !== j),
                                    slideSizes: album.slideSizes
                                      ?.map((n, j) => (j === page ? n - 1 : n))
                                      .filter(Boolean),
                                  })
                                }
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )
              })}
              <div className="show-row">
                <button className={small} disabled={index === 0} onClick={() => reorder(index - 1)}>
                  ← Earlier album
                </button>
                <button
                  className={small}
                  disabled={index === draft.albums.length - 1}
                  onClick={() => reorder(index + 1)}
                >
                  Later album →
                </button>
                <button
                  className="admin-btn admin-btn--quiet admin-btn--small"
                  onClick={() =>
                    setConfirm({
                      title: 'Remove this album?',
                      body: `Remove “${text(album.title)}” and its ${album.photos.length} photos from this slideshow?`,
                      ok: 'Remove album',
                      run: () => {
                        update({ albums: draft.albums.filter((_, i) => i !== index) })
                        select(Math.max(0, index - 1))
                      },
                    })
                  }
                >
                  Remove album
                </button>
              </div>
            </>
          )}
        </section>
        <section className="admin-card show-settings">
          <h3>Welcome screen</h3>
          {(['names', 'title', 'date', 'venue'] as const).map((key) => (
            <label key={key}>
              {{ names: 'Couple’s names', title: 'Occasion', date: 'Date', venue: 'Venue' }[key]}
              <input
                className="admin-input"
                maxLength={key === 'names' ? 45 : 80}
                value={text(draft.event[key])}
                onChange={(e) => {
                  const value = e.target.value
                  update({ event: { ...draft.event, [key]: value || key === 'title' ? { en: value } : null } })
                }}
              />
            </label>
          ))}
          <h3>Timing</h3>
          {(['welcomeSeconds', 'seconds'] as const).map((key) => (
            <label key={key}>
              {key === 'seconds' ? 'Each photo slide' : 'Welcome card'}
              <select
                className="admin-input"
                value={draft[key]}
                onChange={(e) => update({ [key]: Number(e.target.value) })}
              >
                {Array.from({ length: key === 'seconds' ? 27 : 57 }, (_, i) => i + 4).map((n) => (
                  <option key={n} value={n}>
                    {n} seconds
                  </option>
                ))}
              </select>
            </label>
          ))}
          <p className="admin-muted admin-small">
            Use Host controls → Welcome to show the loop before the quiz. Game breaks use the same photos.
          </p>
          <button className={small} onClick={reset}>
            {demo ? 'Restore sample photos' : 'Restore original albums'}
          </button>
          {dirty && (
            <button
              className="admin-btn admin-btn--quiet admin-btn--small"
              onClick={() =>
                setConfirm({
                  title: 'Discard unsaved changes?',
                  body: 'Return to the last saved slideshow in this tab.',
                  ok: 'Discard changes',
                  run: () => {
                    setDraft(saved)
                    select(0)
                    setError('')
                    setNotice('')
                  },
                })
              }
            >
              Discard changes
            </button>
          )}
        </section>
      </fieldset>
      {confirm && (
        <ConfirmDialog
          confirm={{ ...confirm, danger: true }}
          onCancel={() => setConfirm(null)}
          onOk={() => {
            setConfirm(null)
            confirm.run()
          }}
        />
      )}
      {preview && active && (
        <Preview
          initial={preview}
          draft={draft}
          snapshot={snapshot}
          joinUrl={demo?.joinUrl ?? snapshot.joinUrl}
          close={() => setPreview(null)}
        />
      )}
    </main>
  )
}

function Preview({
  initial,
  draft,
  snapshot,
  joinUrl,
  close,
}: {
  initial: string
  draft: Presentation
  snapshot: AdminSnapshot
  joinUrl: string
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [start, setStart] = useState(initial)
  const [, albumIndex, page] = start.split(':')
  const content = useMemo(() => screenContent(draft), [draft])
  useEffect(() => {
    const el = dialog.current
    el?.showModal()
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = DISPLAY_FONTS
    document.head.append(link)
    return () => {
      link.remove()
      el?.close()
    }
  }, [])
  return (
    <dialog className="show-preview" aria-label="Slideshow preview" ref={dialog} onCancel={close}>
      <div className="show-between">
        <label>
          Preview{' '}
          <select aria-label="Preview from" value={start} onChange={(e) => setStart(e.currentTarget.value)}>
            <option value="welcome">Welcome card</option>
            {draft.albums.map((a, i) => {
              const title = pick(snapshot.languages?.[0] ?? 'en', a.title)
              return (
                a.photos.length > 0 && (
                  <optgroup key={a.id} label={title}>
                    <option value={'album:' + a.id}>{title}</option>
                    {pagesOf(a.photos, a.perPage, a.slideSizes).map((group, j) => (
                      <option key={j} value={'slide:' + i + ':' + j}>
                        {title} · Slide {j + 1} ({group.length})
                      </option>
                    ))}
                  </optgroup>
                )
              )
            })}
          </select>
        </label>
        <button className={small} autoFocus onClick={close}>
          Close preview
        </button>
      </div>
      <div className="show-frame">
        <div className="scr scr--welcome">
          <div className="scr__stage">
            <QuizLanguages.Provider value={snapshot.languages ?? defaultLanguages}>
              {start.startsWith('slide:') ? (
                <SlidePreview
                  key={start}
                  content={content}
                  albumId={draft.albums[Number(albumIndex)].id}
                  page={Number(page)}
                />
              ) : (
                <Welcome key={start} start={start} content={content} joinUrl={joinUrl} room={snapshot.room} />
              )}
            </QuizLanguages.Provider>
          </div>
        </div>
      </div>
    </dialog>
  )
}
