import { useQuizLanguages } from '../../lang'
import { languageTag } from '../../../../shared/quiz'
import { pick } from '../../../../shared/i18n'
import { useEffect, useMemo, useState, useRef } from 'react'
import type { EventInfo } from '../../../../shared/event'
import type { I18nText } from '../../../../shared/quiz'
import { useFitText } from './useFitText'
import { Bi } from './Bi'
import { useQrCode } from './Lobby'
import { displayUrl } from './logic'
import { Backdrop } from './PhotoSlide'
import { pagesOf } from './polaroids'
import { Polaroids } from './PolaroidScene'
import { st } from './strings'
import type { ScreenContent } from './useScreenContent'
import { nextScene, sceneKey, sceneMs, sceneSequence, type Scene } from './welcomeScenes'
import './welcome.css'

// The big screen from arrival until the game: one calm loop of the welcome card and the slideshow albums as
// polaroids. Built for a bright room: deep tones, bold type.

/** A scene on screen; `n` counts scenes shown, so a repeat (a loop of one scene) replays its fade. */
type At = { key: string; n: number }
/** The scene on screen and the one under it while it fades in. */
type Showing = { current: At; leaving: At | null }

export function Welcome({
  content,
  joinUrl,
  room,
  start = 'welcome',
}: {
  content: ScreenContent
  joinUrl: string
  room: string
  start?: string
}) {
  const { albums, drop, event } = content
  const [showing, setShowing] = useState<Showing | null>(null)
  const scenes = useMemo(() => (albums ? sceneSequence(albums) : []), [albums])

  useEffect(() => {
    if (albums !== null && showing === null) setShowing({ current: { key: start, n: 0 }, leaving: null })
  }, [albums, showing, start])

  // One timer per scene shown, as long as that scene asks for. A scene that has gone (an album whose photos all
  // broke) moves on at once.
  useEffect(() => {
    if (!showing) return
    const scene = scenes.find((s) => sceneKey(s) === showing.current.key)
    const id = window.setTimeout(
      () =>
        setShowing({
          current: { key: sceneKey(nextScene(scenes, showing.current.key)), n: showing.current.n + 1 },
          leaving: showing.current,
        }),
      scene ? sceneMs(scene, content.welcomeMs) : 0,
    )
    return () => window.clearTimeout(id)
  }, [showing, scenes, content.welcomeMs])

  const render = (at: At | null, state: 'is-active' | 'is-leaving') => {
    const scene = at && scenes.find((s) => sceneKey(s) === at.key)
    return scene && at ? (
      <SceneView
        key={`${at.key}:${at.n}`}
        scene={scene}
        state={state}
        event={event}
        joinUrl={joinUrl}
        room={room}
        onBroken={drop}
      />
    ) : null
  }

  return (
    <div className="scr-welcome">
      {showing && render(showing.leaving, 'is-leaving')}
      {showing && render(showing.current, 'is-active')}
    </div>
  )
}

/** Hold one slide for inspection, using the album's real backdrop and frame positions. */
export function SlidePreview({ content, albumId, page }: { content: ScreenContent; albumId: string; page: number }) {
  const scene = sceneSequence(content.albums ?? []).find((s) => s.kind === 'album' && s.album.id === albumId)
  if (scene?.kind !== 'album') return null
  const album = scene.album
  const prints = pagesOf(album.prints, album.perPage, album.slideSizes)[page]
  if (!prints) return null
  return (
    <div className="scr-welcome">
      <AlbumScene
        scene={{ ...scene, album: { ...album, prints, perPage: prints.length, slideSizes: undefined } }}
        state="is-active"
        onBroken={content.drop}
      />
    </div>
  )
}

function SceneView({
  scene,
  state,
  event,
  joinUrl,
  room,
  onBroken,
}: {
  scene: Scene
  state: string
  event: EventInfo | null
  joinUrl: string
  room: string
  onBroken: (url: string) => void
}) {
  switch (scene.kind) {
    case 'welcome':
      return (
        <div className={`scr-scene scr-scene--welcome ${state}`}>
          {scene.backdrop && <Backdrop slide={scene.backdrop} blurred={false} onBroken={onBroken} />}
          <div className="scr-scene__shade" />
          <TitleCard event={event} />
          <JoinCard joinUrl={joinUrl} room={room} />
        </div>
      )
    case 'album':
      return <AlbumScene scene={scene} state={state} onBroken={onBroken} />
    default: {
      const _exhaustive: never = scene
      return _exhaustive
    }
  }
}

function AlbumScene({
  scene,
  state,
  onBroken,
}: {
  scene: Extract<Scene, { kind: 'album' }>
  state: string
  onBroken: (url: string) => void
}) {
  return (
    <div className={`scr-scene scr-scene--polaroids ${state}`}>
      {scene.backdrop && <Backdrop slide={scene.backdrop} blurred onBroken={onBroken} />}
      <Polaroids album={scene.album} mirror={scene.mirror} onBroken={onBroken} />
    </div>
  )
}

/** Welcome, who it is for, then the occasion, date and venue: each line only when event.json has it. */
function TitleCard({ event }: { event: EventInfo | null }) {
  const [first, second] = useQuizLanguages()
  const headline = event?.names ?? event?.title
  const card = useRef<HTMLDivElement>(null)
  useFitText(card, JSON.stringify([event, first, second]))
  return (
    <div ref={card} className="scr-title-card">
      <div className="scr-title-card__hello">
        <span className="scr-title-card__script" lang={languageTag(first)}>
          {st(first, 'welcome')}
        </span>
        <span className="scr-title-card__brush" lang={languageTag(second)}>
          {st(second, 'welcome')}
        </span>
      </div>
      {headline && (
        <div className="scr-title-card__names" lang={languageTag(first)}>
          {pick(first, headline)}
        </div>
      )}
      {event?.names && <Pair className="scr-title-card__occasion" text={event.title} />}
      {event?.date && <Pair className="scr-title-card__date" text={event.date} />}
      {event?.venue && <Pair className="scr-title-card__venue" text={event.venue} />}
    </div>
  )
}

/** "English · 中文" on one line, or just one when both say the same. */
function Pair({ text, className }: { text: I18nText; className: string }) {
  const [first, second] = useQuizLanguages()
  return (
    <div className={className}>
      <span lang={languageTag(first)}>{pick(first, text)}</span>
      {pick(second, text) !== pick(first, text) && (
        <>
          <span className="scr-title-card__dot">·</span>
          <span lang={languageTag(second)}>{pick(second, text)}</span>
        </>
      )}
    </div>
  )
}

/** Guests arrive while the loop runs, so the way in is on the card the whole time. */
function JoinCard({ joinUrl, room }: { joinUrl: string; room: string }) {
  const qr = useQrCode(joinUrl)
  return (
    <aside className="scr-welcome-join">
      <div className="scr-welcome-join__qr">{qr && <img src={qr} alt="" />}</div>
      <Bi k="scanToJoin" className="scr-welcome-join__head" />
      <p className="scr-welcome-join__url">{displayUrl(joinUrl)}</p>
      <p className="scr-welcome-join__room">
        <Bi k="roomCode" layout="inline" /> <strong>{room}</strong>
      </p>
    </aside>
  )
}
