import { useEffect, useMemo, useRef, useState } from 'react'
import { MAX_ALBUM_PHOTOS, type Album, type Presentation, type SlideshowPhoto } from '../../../../../shared/event'
import type { AdminSnapshot, AdminToken } from '../../../../../shared/protocol'
import { defaultLanguages, languageNames, type I18nText } from '../../../../../shared/quiz'
import { pick } from '../../../../../shared/i18n'
import { QuizLanguages } from '../../../lang'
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
const total = (show: Presentation) => show.albums.reduce((sum, a) => sum + a.photos.length, 0)
const small = 'admin-btn admin-btn--small admin-btn--outline'
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Please try again.')

export function SlideshowEditor({ active, token, demo, snapshot }: Props) {
  const [saved, setSaved] = useState<Presentation | null>(demo?.sample ?? null)
  const [draft, setDraft] = useState(saved)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [confirm, setConfirm] = useState<{
    title: string
    body: string
    ok: string
    danger?: boolean
    run: () => void
  } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const target = useRef({ index: 0, at: -1 })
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
  const [first, second] = languages
  const update = (patch: Partial<Presentation>) => {
    setDraft({ ...draft, ...patch })
    setNotice('')
    setError('')
  }
  const edit = (index: number, patch: Partial<Album>) =>
    update({ albums: draft.albums.map((a, i) => (i === index ? { ...a, ...patch } : a)) })
  const focusAlbum = (id: string) =>
    requestAnimationFrame(() => {
      const field = document.getElementById('album-name-' + id)
      if (field instanceof HTMLInputElement) {
        field.focus({ preventScroll: true })
        field.select()
        field.scrollIntoView({ block: 'center' })
      }
    })
  const newAlbum = (name: string): Album => ({
    id: 'album-' + crypto.getRandomValues(new Uint32Array(3)).join('-'),
    title: { [first]: name },
    photos: [],
  })
  const appendAlbum = () => {
    const album = newAlbum('Album ' + (draft.albums.length + 1))
    update({ albums: [...draft.albums, album] })
    focusAlbum(album.id)
  }
  const choose = (index: number, at = -1) => {
    target.current = { index, at }
    if (input.current) {
      input.current.multiple = at < 0
      input.current.click()
    }
  }
  const add = async (index: number, list: File[], at = -1, approved = false) => {
    if (!list.length || busy) return
    const album = draft.albums[index]
    const free = MAX_ALBUM_PHOTOS - album.photos.length
    if (at < 0 && list.length > free && !approved) {
      const count = Math.ceil((list.length - free) / MAX_ALBUM_PHOTOS)
      setConfirm({
        title: count === 1 ? 'Add another album?' : 'Add ' + count + ' more albums?',
        body: 'Each album shows up to three photos on one slide. Put the extra photos in new albums after this one. You can name each album separately.',
        ok: count === 1 ? 'Add album' : 'Add albums',
        danger: false,
        run: () => void add(index, list, at, true),
      })
      return
    }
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
      const next = [...album.photos]
      if (at >= 0) next[at] = photos.splice(0, 1)[0]
      else next.push(...photos.splice(0, free))
      const added: Album[] = []
      while (photos.length) {
        const extra = newAlbum('Album ' + (draft.albums.length + added.length + 1))
        extra.photos = photos.splice(0, MAX_ALBUM_PHOTOS)
        added.push(extra)
      }
      const albums = [...draft.albums]
      albums.splice(index, 1, { ...album, photos: next }, ...added)
      update({ albums })
      if (added.length) focusAlbum(added[0].id)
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
    draft.albums.every((a) => text(a.title).trim() && Object.values(a.title).every((t) => t?.trim())) &&
    Object.values(draft.event).every((value) => !value || text(value).trim())
  const sample =
    draft.version === 'original' &&
    draft.albums.length === 4 &&
    ['01-places', '02-road-trip', '03-city-lights', '04-date-nights'].every((id) =>
      draft.albums.some((a) => a.id === id),
    ) &&
    !draft.albums.some((a) => a.photos.some((p) => p.url.startsWith('blob:')))
  const movePhoto = (from: number, i: number, to: number, j?: number) => {
    const albums = draft.albums.map((a) => ({ ...a, photos: [...a.photos] }))
    const source = albums[from],
      dest = albums[to]
    if (!source?.photos[i] || !dest || busy) return
    if (from === to) dest.photos = move(dest.photos, i, j ?? dest.photos.length - 1)
    else if (dest.photos.length < MAX_ALBUM_PHOTOS) {
      dest.photos.splice(j ?? dest.photos.length, 0, ...source.photos.splice(i, 1))
    } else if (j !== undefined && dest.photos[j]) {
      const original = dest.photos[j]
      dest.photos[j] = source.photos[i]
      source.photos[i] = original
    } else {
      setError('That album is full. Drop onto a photo to swap the two pictures.')
      return
    }
    update({ albums })
  }
  const reset = () =>
    setConfirm({
      title: demo ? 'Restore sample photos?' : 'Restore original albums?',
      body: 'This replaces the albums in your draft. Your wedding details stay the same. Save to apply the change.',
      ok: 'Restore albums',
      run: () => void restore(),
    })
  return (
    <main className="show-editor" onDragOver={(e) => e.preventDefault()} onDrop={(e) => e.preventDefault()}>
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
        <section className="show-albums">
          <div className="show-between">
            <h3>
              Albums <span>· {total(draft)} photos</span>
            </h3>
            <button className={small} onClick={appendAlbum}>
              + Add album
            </button>
          </div>
          <p className="admin-small admin-muted">
            Each album is one slide. Give it a title and add one to three photos. Drag albums to change the order.
          </p>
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
              void add(target.current.index, list, target.current.at)
            }}
          />
          {sample && (
            <div className="show-between show-samples">
              <span>Ready to replace the sample albums?</span>
              <button
                className={small}
                onClick={() =>
                  setConfirm({
                    title: 'Start with your photos?',
                    body: 'Replace all sample albums with one empty album. You can undo this before saving.',
                    ok: 'Start fresh',
                    run: () => {
                      const a = newAlbum('Our story')
                      update({ albums: [a] })
                      focusAlbum(a.id)
                    },
                  })
                }
              >
                Start with my photos
              </button>
            </div>
          )}
          {draft.albums.map((album, index) => {
            const count = album.photos.length
            const name = text(album.title)
            const reorder = (to: number) => update({ albums: move(draft.albums, index, to) })
            const drop = (e: React.DragEvent, j?: number) => {
              e.preventDefault()
              e.stopPropagation()
              setOver(null)
              if (busy) return
              const origin = e.dataTransfer.getData('application/x-wedding-album')
              const photo = e.dataTransfer.getData('application/x-wedding-photo')
              if (origin) update({ albums: move(draft.albums, Number(origin), index) })
              else if (photo) {
                const [from, i] = photo.split(':').map(Number)
                movePhoto(from, i, index, j)
              } else void add(index, Array.from(e.dataTransfer.files))
            }
            return (
              <article
                className={'admin-card show-album' + (over === index ? ' is-over' : '')}
                key={album.id}
                aria-label={'Slide ' + (index + 1)}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOver(index)
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null)
                }}
                onDrop={(e) => drop(e)}
                onDragEnd={() => setOver(null)}
              >
                <header className="show-between">
                  <h4
                    draggable={!busy}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('application/x-wedding-album', String(index))
                    }}
                  >
                    <span aria-hidden="true">⠿</span> Slide {index + 1}{' '}
                    <small>
                      · {count} {count === 1 ? 'photo' : 'photos'}
                    </small>
                  </h4>
                  <div className="show-tools">
                    <button disabled={!index} aria-label="Move album earlier" onClick={() => reorder(index - 1)}>
                      ↑
                    </button>
                    <button
                      disabled={index === draft.albums.length - 1}
                      aria-label="Move album later"
                      onClick={() => reorder(index + 1)}
                    >
                      ↓
                    </button>
                    <button
                      disabled={!count}
                      className="show-look"
                      aria-label={'Preview slide ' + (index + 1)}
                      onClick={() => setPreview('album:' + album.id)}
                    >
                      Preview
                    </button>
                    <button
                      className="show-delete"
                      aria-label="Remove album"
                      onClick={() =>
                        setConfirm({
                          title: 'Remove this album?',
                          body: 'Remove “' + name + '” and its photos from the slideshow?',
                          ok: 'Remove album',
                          run: () => update({ albums: draft.albums.filter((a) => a.id !== album.id) }),
                        })
                      }
                    >
                      ×
                    </button>
                  </div>
                </header>
                <div className="show-fields">
                  <label>
                    Album name
                    <input
                      id={'album-name-' + album.id}
                      className="admin-input"
                      maxLength={55}
                      value={name}
                      onChange={(e) => edit(index, { title: { ...album.title, [first]: e.target.value } })}
                    />
                  </label>
                  <label>
                    {languageNames[second]} (optional)
                    <input
                      className="admin-input"
                      maxLength={55}
                      placeholder="Translation"
                      value={album.title[second] ?? ''}
                      onChange={(e) => {
                        const title = { ...album.title, [first]: name }
                        if (e.target.value) title[second] = e.target.value
                        else delete title[second]
                        edit(index, { title })
                      }}
                    />
                  </label>
                </div>
                <div className="show-grid">
                  {album.photos.map((photo, i) => (
                    <div
                      className="show-photo"
                      key={photo.url}
                      draggable={!busy}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('application/x-wedding-photo', index + ':' + i)
                      }}
                      onDrop={(e) => drop(e, i)}
                    >
                      <img src={photo.url} alt={'Photo ' + (i + 1)} draggable={false} />
                      <span className="show-number">{i + 1}</span>
                      <div className="show-photo-buttons">
                        <button
                          aria-label={'Move photo ' + (i + 1) + ' earlier'}
                          disabled={!i}
                          onClick={() => movePhoto(index, i, index, i - 1)}
                        >
                          ←
                        </button>
                        <button
                          aria-label={'Move photo ' + (i + 1) + ' later'}
                          disabled={i === count - 1}
                          onClick={() => movePhoto(index, i, index, i + 1)}
                        >
                          →
                        </button>
                        <button aria-label={'Replace photo ' + (i + 1)} onClick={() => choose(index, i)}>
                          Replace
                        </button>
                        <button
                          aria-label={'Remove photo ' + (i + 1)}
                          onClick={() => edit(index, { photos: album.photos.filter((_, j) => i !== j) })}
                        >
                          ×
                        </button>
                      </div>
                      {draft.albums.length > 1 && (
                        <select
                          className="show-move"
                          aria-label={'Move photo ' + (i + 1) + ' to album'}
                          value=""
                          onChange={(e) => movePhoto(index, i, Number(e.target.value))}
                        >
                          <option disabled value="">
                            Move to album…
                          </option>
                          {draft.albums.map(
                            (other, j) =>
                              index !== j && (
                                <option key={other.id} value={j} disabled={other.photos.length >= MAX_ALBUM_PHOTOS}>
                                  {j + 1}. {text(other.title)}
                                  {other.photos.length >= MAX_ALBUM_PHOTOS ? ' (full)' : ''}
                                </option>
                              ),
                          )}
                        </select>
                      )}
                    </div>
                  ))}
                  {count < MAX_ALBUM_PHOTOS && (
                    <button className={'show-drop' + (!count ? ' is-empty' : '')} onClick={() => choose(index)}>
                      <strong>+ Add photos</strong>
                      <span>
                        {count ? 'Room for ' + (MAX_ALBUM_PHOTOS - count) + ' more' : 'Drop up to 3 photos here'}
                      </span>
                    </button>
                  )}
                </div>
                {!count && (
                  <p className="admin-small admin-muted">Empty albums stay in the editor until you add a photo.</p>
                )}
              </article>
            )
          })}
          {draft.albums.length > 0 && (
            <button className={small} onClick={appendAlbum}>
              + Add album
            </button>
          )}
          <p className="admin-small admin-muted">
            JPEG, PNG or WebP · up to 30 MB each. The first photo sets the welcome background.
          </p>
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
          confirm={{ danger: true, ...confirm }}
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
            <option value="welcome">Play full slideshow</option>
            {draft.albums.map(
              (a) =>
                a.photos.length > 0 && (
                  <option key={a.id} value={'album:' + a.id}>
                    {pick(snapshot.languages?.[0] ?? 'en', a.title)}
                  </option>
                ),
            )}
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
              {start === 'welcome' ? (
                <Welcome content={content} joinUrl={joinUrl} room={snapshot.room} />
              ) : (
                <SlidePreview key={start} content={content} albumId={start.slice(6)} />
              )}
            </QuizLanguages.Provider>
          </div>
        </div>
      </div>
    </dialog>
  )
}
