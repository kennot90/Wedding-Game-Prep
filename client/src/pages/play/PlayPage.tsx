import { languageTag } from '../../../../shared/quiz'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { PlayerSnapshot } from '../../../../shared/protocol'
import { GuestLanguages, useLang } from '../../lang'
import { googleLabelLanguage } from '../../maps/mapConfig'
import { quietStage, reloadForMapLanguage } from '../../maps/mapLanguage'
import { useNewVersionReload } from '../../live/newVersion'
import { createServerClock } from '../../live/socket'
import { useFixture } from '../../live/useFixture'
import { GameScreen, Kicked } from './GameScreens'
import { LanguageStep, NameStep, StatusStep } from './JoinScreens'
import { PlayBar } from './PlayBar'
import { useGuestSession, type GuestActions } from './useGuestSession'
import './play.css'
import './play-round.css'
import './play-standings.css'

/** /play: the guest's phone. `?fixture=<stage>` (dev only) renders sample data without a server. */
export function PlayPage() {
  usePlayTypeScale()
  // Decided before the first render so fixture mode never opens a socket or asks the server for a room.
  const [fixtureMode] = useState(
    () => import.meta.env.DEV && new URLSearchParams(window.location.search).has('fixture'),
  )
  return fixtureMode ? (
    <PlayFrame>
      <FixturePlay />
    </PlayFrame>
  ) : (
    <LivePlay />
  )
}
function PlayFrame({ children }: { children: ReactNode }) {
  const { lang } = useLang()
  return (
    <div className="screen play" lang={languageTag(lang)}>
      {children}
    </div>
  )
}

function LivePlay() {
  const { lang } = useLang()
  const session = useGuestSession(lang)
  return (
    <GuestLanguages languages={session.languages}>
      <PlayFrame>
        <GuestFlow session={session} />
      </PlayFrame>
    </GuestLanguages>
  )
}
function GuestFlow({ session }: { session: ReturnType<typeof useGuestSession> }) {
  const { lang } = useLang()
  const { join, dispatch, live, connected, actions, leave, playHere } = session
  // Here rather than in the game screen, so a stale page on the join form (whose join the server refuses) updates too.
  // Not a tab that stepped aside: reloaded, it would take the guest from the window beside it. It updates once back.
  useNewVersionReload(join.step !== 'elsewhere' && (live ? quietStage(live.snapshot.stage.name) : true))

  switch (join.step) {
    case 'finding-room':
      return <Shell screen={<StatusStep text="findingRoom" />} />
    case 'no-room':
      return (
        <Shell
          screen={
            <StatusStep text="noRoom" action={{ label: 'retry', onClick: () => dispatch({ type: 'retry-room' }) }} />
          }
        />
      )
    case 'language':
      return <Shell screen={<LanguageStep onPicked={() => dispatch({ type: 'language-picked' })} />} />
    case 'name':
    case 'joining': {
      // A known guest rejoining keeps the last screen under a banner instead of seeing the form.
      if (join.step === 'joining' && join.token) {
        if (!live) return <Shell screen={<StatusStep text="connecting" />} />
        return <LiveGame live={live} connected={false} actions={actions} onLeave={leave} />
      }
      return (
        <Shell
          screen={
            <NameStep
              name={join.name}
              intro={join.step === 'name' ? join.intro : 'welcome'}
              error={join.step === 'name' ? join.error : null}
              busy={join.step === 'joining'}
              onChange={(name) => dispatch({ type: 'name-changed', name })}
              onSubmit={() => dispatch({ type: 'name-submitted' })}
              onBack={() => dispatch({ type: 'back' })}
            />
          }
        />
      )
    }
    case 'joined':
      if (!live) return <Shell screen={<StatusStep text="connecting" />} reconnecting={!connected} />
      return <LiveGame live={live} connected={connected} actions={actions} onLeave={leave} />
    case 'elsewhere':
      return <Shell screen={<StatusStep text="elsewhereBody" action={{ label: 'playHere', onClick: playHere }} />} />
    case 'kicked':
      return <Shell screen={<Kicked lang={lang} />} />
    default: {
      const _exhaustive: never = join
      return _exhaustive
    }
  }
}

function Shell({ screen, reconnecting = false }: { screen: ReactNode; reconnecting?: boolean }) {
  return (
    <>
      <PlayBar me={null} reconnecting={reconnecting} />
      {screen}
    </>
  )
}

export function LiveGame(props: {
  live: { snapshot: PlayerSnapshot; offsetMs: number }
  connected: boolean
  actions: GuestActions
  onLeave: () => void
}) {
  const { lang } = useLang()
  const { snapshot, offsetMs } = props.live
  const stage = snapshot.stage.name
  useEffect(() => {
    if (reloadForMapLanguage(googleLabelLanguage(), lang, stage)) window.location.reload()
  }, [lang, stage])
  return (
    <>
      <PlayBar me={snapshot.me} reconnecting={!props.connected} />
      <GameScreen
        snapshot={snapshot}
        offsetMs={offsetMs}
        lang={lang}
        connected={props.connected}
        actions={props.actions}
        onLeave={props.onLeave}
      />
    </>
  )
}

/** Sample snapshots with a local stand-in for the server, so a tap or Confirm visibly locks the answer. */
function FixturePlay() {
  const fixture = useFixture((f, stage) => f.playerFixture(stage))
  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(null)
  const [offsetMs, setOffsetMs] = useState(0)
  useEffect(() => {
    if (!fixture) return
    setSnapshot(fixture)
    setOffsetMs(createServerClock().offset(fixture.serverNow, Date.now()))
  }, [fixture])

  const actions = useMemo<GuestActions>(
    () => ({
      draft: () => {},
      submit: async (req) => {
        setSnapshot((s) => {
          if (!s || s.stage.name !== 'question') return s
          return { ...s, stage: { ...s.stage, mine: { answer: req.answer, locked: true } } }
        })
        return 'ok'
      },
    }),
    [],
  )

  if (!snapshot) return <Shell screen={<StatusStep text="connecting" />} />
  return <LiveGame live={{ snapshot, offsetMs }} connected actions={actions} onLeave={() => {}} />
}

/** Guests read the game at arm's length, some without glasses: the play page sets a larger type scale. */
export function usePlayTypeScale() {
  useEffect(() => {
    const root = document.documentElement
    root.dataset.view = 'play'
    return () => {
      delete root.dataset.view
    }
  }, [])
}
