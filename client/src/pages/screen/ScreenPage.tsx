import { QuizLanguages } from '../../lang'
import { defaultLanguages } from '../../../../shared/quiz'
// Shared screen styles load before each view's own stylesheet so the views can override them.
import './screen.css'
import { useEffect, type ReactNode } from 'react'
import type { ScreenSnapshot, Timer } from '../../../../shared/protocol'
import { useNewVersionReload } from '../../live/newVersion'
import { remainingMs, useNow } from '../../live/socket'
import { useFixture } from '../../live/useFixture'
import { Bi } from './Bi'
import { st } from './strings'
import { Lobby } from './Lobby'
import { QuestionView } from './QuestionView'
import { ChoiceReveal, MapReveal } from './Reveal'
import { Leaderboard } from './Leaderboard'
import { Podium } from './Standings'
import { Welcome } from './Welcome'
import { PhotoBreak } from './PhotoBreak'
import { displayUrl } from './logic'
import { useScreenContent, type ScreenContent } from './useScreenContent'
import { useScreenFeed, type Received } from './useScreenFeed'

// The projector page. Designed on a 1920×1080 stage that scales to any 16:9 window (see screen.css).

export const DISPLAY_FONTS =
  'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Great+Vibes&family=Ma+Shan+Zheng&family=Noto+Serif+SC:wght@600;700&display=swap'

export function ScreenPage() {
  useScreenChrome()
  // The projector is never mid-tap, so it can take a new version the moment one is live.
  useNewVersionReload(true)
  const fixtureMode = import.meta.env.DEV && new URLSearchParams(window.location.search).has('fixture')
  const fixture = useFixture((f, stage) => f.screenFixture(stage))
  const feed = useScreenFeed(!fixtureMode)
  const content = useScreenContent()

  if (fixtureMode) {
    return (
      <Shell dark={fixture !== null && onPhotos(fixture)}>
        {fixture && <Stage received={{ snap: fixture, offset: 0 }} content={content} />}
      </Shell>
    )
  }
  switch (feed.status) {
    case 'resolving':
      return <TitleCard k="connecting" />
    case 'no-room':
      return <TitleCard k="noRoom" hint />
    case 'watching':
      if (!feed.latest) return <TitleCard k={feed.connected ? 'connecting' : 'reconnecting'} />
      return (
        <Shell dark={onPhotos(feed.latest.snap)}>
          <Stage received={feed.latest} content={content} />
          {!feed.connected && (
            <QuizLanguages.Provider value={feed.latest.snap.languages ?? defaultLanguages}>
              <Bi k="reconnecting" className="scr-offline" layout="inline" />
            </QuizLanguages.Provider>
          )}
        </Shell>
      )
    default: {
      const _exhaustive: never = feed
      return _exhaustive
    }
  }
}

/** The welcome loop and photo breaks fill the screen with the slideshow photos on a dark ground. */
export function PreviewScreen({ snapshot, content }: { snapshot: ScreenSnapshot; content: ScreenContent }) {
  useScreenChrome()
  return (
    <Shell dark={onPhotos(snapshot)}>
      <Stage received={{ snap: snapshot, offset: 0 }} content={content} />
    </Shell>
  )
}

function onPhotos(snap: ScreenSnapshot): boolean {
  return snap.screen === 'welcome' || snap.stage.name === 'break'
}

function Stage(props: { received: Received; content: ScreenContent }) {
  return (
    <QuizLanguages.Provider value={props.received.snap.languages ?? defaultLanguages}>
      <StageContent {...props} />
    </QuizLanguages.Provider>
  )
}
function StageContent({ received, content }: { received: Received; content: ScreenContent }) {
  const { snap } = received
  if (snap.screen === 'welcome')
    return <Welcome key={content.version} content={content} joinUrl={snap.joinUrl} room={snap.room} />
  if (snap.stage.name === 'break')
    return (
      <PhotoBreak
        key={snap.stage.index + ':' + content.version}
        stage={snap.stage}
        offset={received.offset}
        content={content}
      />
    )
  const showFooter = snap.stage.name === 'question' || snap.stage.name === 'leaderboard'
  return (
    <>
      <CurrentStage received={received} />
      {showFooter && <JoinFooter snap={snap} />}
      {snap.stage.name === 'reveal' && snap.autoStep && <NextIn timer={snap.autoStep} offset={received.offset} />}
    </>
  )
}

function CurrentStage({ received: { snap, offset } }: { received: Received }) {
  const stage = snap.stage
  switch (stage.name) {
    case 'lobby':
      return <Lobby snap={snap} names={stage.names} />
    case 'question':
      return (
        <QuestionView
          snap={snap}
          index={stage.index}
          question={stage.question}
          timer={stage.timer}
          answered={stage.answered}
          offset={offset}
        />
      )
    case 'reveal':
      return stage.question.kind === 'map' ? (
        <MapReveal index={stage.index} rounds={snap.rounds} question={stage.question} pins={stage.pins} />
      ) : (
        <ChoiceReveal
          index={stage.index}
          rounds={snap.rounds}
          question={stage.question}
          choiceCounts={stage.choiceCounts}
        />
      )
    case 'leaderboard':
      return <Leaderboard key={stage.index} index={stage.index} rounds={snap.rounds} rows={stage.rows} />
    case 'break':
      // Drawn full screen by `Stage`, without the join footer.
      return null
    case 'podium':
      return <Podium revealed={stage.revealed} top={stage.top} />
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

/** How long the emcee has to talk about the answer before the game moves on by itself. */
function NextIn({ timer, offset }: { timer: Timer; offset: number }) {
  const now = useNow(timer.kind === 'running', 250)
  const seconds = Math.ceil(remainingMs(timer, offset, now) / 1000)
  return (
    <div className="scr-next-in" aria-live="off">
      <span className="scr-next-in__label">
        <Bi k="nextIn" layout="inline" />
      </span>
      <span className="scr-next-in__secs">{timer.kind === 'paused' ? '‖' : seconds}</span>
    </div>
  )
}

/** Late guests can still join, so the address stays on screen between rounds. */
function JoinFooter({ snap }: { snap: ScreenSnapshot }) {
  return (
    <footer className="scr-footer">
      <Bi k="joinAt" layout="inline" /> <strong>{displayUrl(snap.joinUrl)}</strong>
      <span className="scr-footer__dot">·</span>
      <Bi k="roomCode" layout="inline" /> <strong>{snap.room}</strong>
    </footer>
  )
}

/** `dark` paints the whole window behind the photos, so a 16:10 window's letterbox bars match them. */
function Shell({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <main className={`scr${dark ? ' scr--welcome' : ''}`}>
      <div className="scr__stage">{children}</div>
    </main>
  )
}

function TitleCard({ k, hint = false }: { k: 'connecting' | 'reconnecting' | 'noRoom'; hint?: boolean }) {
  return (
    <Shell>
      <div className="scr-card-page">
        <h1 className="scr-title__en">{st('en', 'title')}</h1>
        <p className="scr-title__zh" lang="zh-Hans">
          {st('zh', 'title')}
        </p>
        <Bi k={k} className="scr-card-page__status" layout="inline" />
        {hint && <Bi k="noRoomHint" className="scr-card-page__hint" layout="inline" />}
      </div>
    </Shell>
  )
}

/** Projector contrast tokens, display fonts and the tab title, for as long as the page is open. */
function useScreenChrome() {
  useEffect(() => {
    const root = document.documentElement
    root.dataset.view = 'screen'
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = DISPLAY_FONTS
    document.head.append(link)
    const title = document.title
    document.title = 'Wedding Quiz · Screen'
    return () => {
      delete root.dataset.view
      link.remove()
      document.title = title
    }
  }, [])
}
