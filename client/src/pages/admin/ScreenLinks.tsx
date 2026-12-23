import { useEffect, useRef, useState } from 'react'
import { s } from './strings'

/** Opens the projector window and hands out the guests' join link. */
export function ScreenLinks({
  joinUrl,
  fixture,
  preview,
}: {
  joinUrl: string
  fixture: boolean
  preview?: () => void
}) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (copy !== 'copied') return
    const id = window.setTimeout(() => setCopy('idle'), 2500)
    return () => window.clearTimeout(id)
  }, [copy])

  if (preview)
    return (
      <section className="admin-card">
        <h2 className="admin-card__title">Projector preview</h2>
        <div className="admin-links">
          <button className="admin-btn admin-btn--outline" type="button" onClick={preview}>
            View big screen
          </button>
          <p className="admin-muted admin-small">
            The rehearsal runs in this tab. Open Guest to play, or Big screen to see the projector. A live event needs a
            server to connect phones.
          </p>
        </div>
      </section>
    )
  const laptopOnly = /^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\])(?:[:/]|$)/i.test(joinUrl)
  const screenUrl = `/screen${fixture ? window.location.search : ''}`

  const openScreen = () => {
    // A named popup (not a tab) so it can be dragged to the projector; reopening focuses the same window.
    const win = window.open(screenUrl, 'wedding-prep-screen', 'popup=yes,width=1280,height=720')
    win?.focus()
  }

  const copyJoin = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl)
      setCopy('copied')
    } catch {
      setCopy('failed')
      inputRef.current?.select()
    }
  }

  return (
    <section className="admin-card" aria-labelledby="admin-links">
      <h2 id="admin-links" className="admin-card__title">
        {s.linksTitle}
      </h2>
      <div className="admin-links">
        <button type="button" className="admin-btn admin-btn--outline" onClick={openScreen}>
          {s.openScreen}
        </button>
        <p className="admin-muted admin-small">{s.openScreenHint}</p>
        {laptopOnly && (
          <p className="admin-alert admin-alert--info">
            {s.laptopOnly}{' '}
            <a href={joinUrl} target="_blank" rel="noopener noreferrer">
              {s.tryGuest}
            </a>
          </p>
        )}
        <div className="admin-copy">
          <input
            ref={inputRef}
            className="admin-input"
            readOnly
            value={joinUrl}
            onFocus={(e) => e.currentTarget.select()}
            aria-label={s.copyJoin}
          />
          <button type="button" className="admin-btn admin-btn--outline" onClick={copyJoin}>
            {copy === 'copied' ? s.copied : s.copyJoin}
          </button>
        </div>
        {copy === 'failed' && <p className="admin-alert admin-alert--error">{s.copyFailed}</p>}
      </div>
    </section>
  )
}
