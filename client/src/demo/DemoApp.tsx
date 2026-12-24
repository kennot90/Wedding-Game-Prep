import { languageTag, defaultLanguages } from '../../../shared/quiz'
import { useMemo, useState, useSyncExternalStore } from 'react'
import { adminSnapshot, playerSnapshot, screenSnapshot } from '../../../server/src/game/snapshots'
import type { AdminCommand } from '../../../shared/protocol'
import { CrashScreen } from '../CrashScreen'
import { GuestLanguages, LangProvider, useLang } from '../lang'
import { navigate, useNavigation } from '../pages/admin/navigation'
import { AdminWorkspace } from '../pages/admin/AdminPage'
import { LiveGame, usePlayTypeScale } from '../pages/play/PlayPage'
import { PlayBar } from '../pages/play/PlayBar'
import { LanguageStep, NameStep } from '../pages/play/JoinScreens'
import type { GuestActions } from '../pages/play/useGuestSession'
import { SeatPage } from '../pages/seat/SeatPage'
import { PreviewScreen } from '../pages/screen/ScreenPage'
import { demoToken, enter, getRoom, guest, leaveGame, respond, send, subscribe } from './room'
import { sampleShow } from './slideshow'
import { screenContent } from '../pages/screen/useScreenContent'
import { Guide } from './Guide'
import './demo.css'

const actions: GuestActions = {
  draft: (req) => {
    respond(req, false)
  },
  submit: async (req) => respond(req, true),
}
// A QR code on a local copy must never expose the computer's folder name.
const demoUrl =
  location.protocol === 'file:' ? 'https://kennot90.github.io/Wedding-Game-Prep/' : new URL('./', location.href).href

function GuestView() {
  usePlayTypeScale()
  const room = useSyncExternalStore(subscribe, getRoom)
  const { lang } = useLang()
  const [languagePicked, pickLanguage] = useState(false)
  const [name, setName] = useState('')
  const player = guest(room)
  const join = () => {
    if (!name.trim()) return
    enter(name.trim(), lang)
  }
  return (
    <div className="screen play" lang={languageTag(lang)}>
      {player ? (
        <LiveGame
          live={{ snapshot: playerSnapshot(room, player, Date.now()), offsetMs: 0 }}
          connected
          actions={actions}
          onLeave={leaveGame}
        />
      ) : (
        <>
          <PlayBar me={null} reconnecting={false} />
          {languagePicked ? (
            <NameStep
              name={name}
              intro="welcome"
              error={null}
              busy={false}
              onChange={setName}
              onSubmit={join}
              onBack={() => pickLanguage(false)}
            />
          ) : (
            <LanguageStep onPicked={() => pickLanguage(true)} />
          )}
        </>
      )}
    </div>
  )
}

function Rehearsal() {
  const [show, setShow] = useState(sampleShow)
  const content = useMemo(() => screenContent(show), [show])
  const navigation = useNavigation()
  const { view, host: hostView } = navigation
  const room = useSyncExternalStore(subscribe, getRoom)
  const { lang: preferred } = useLang()
  const languages = room.quiz.languages ?? defaultLanguages
  const lang = languages.includes(preferred) ? preferred : languages[0]
  const run = async (cmd: AdminCommand) => {
    if (cmd.type === 'start' && room.phase.name === 'lobby') enter('Alex', lang)
    const result = send(cmd)
    if (result.ok && cmd.type === 'start') navigate('guest')
    return result
  }
  const now = Date.now()
  const screen = screenSnapshot(room, demoUrl, now)
  const host = adminSnapshot(room, demoUrl, now)

  return (
    <div className="rehearsal">
      <header className="demo-bar">
        <div className="demo-title">
          <strong>Wedding Prep</strong>
          <span>Demo · This tab only</span>
        </div>
        <nav aria-label="Preview as">
          <button aria-pressed={view === 'host'} onClick={() => navigate(hostView)}>
            Host
          </button>
          <button aria-pressed={view === 'guest'} onClick={() => navigate('guest')}>
            Guest
          </button>
          <button aria-pressed={view === 'screen'} onClick={() => navigate('screen')}>
            Big screen
          </button>
          <button aria-pressed={view === 'seat'} onClick={() => navigate('seat')}>
            Find seat
          </button>
        </nav>
        <div className="demo-actions">
          <Guide returnTo={view === 'host' ? hostView : view} />
        </div>
      </header>
      <section className="demo-admin" hidden={view !== 'host'}>
        <AdminWorkspace
          navigation={navigation}
          demoSlides={{ sample: sampleShow, save: setShow }}
          token={demoToken}
          feed={{ snapshot: host, offsetMs: 0 }}
          send={run}
          connection="fixture"
          onLogout={null}
          openScreen={() => navigate('screen')}
        />
      </section>
      {view === 'guest' && (
        <GuestLanguages languages={languages}>
          <GuestView />
        </GuestLanguages>
      )}
      {view === 'seat' && <SeatPage />}
      {view === 'screen' && <PreviewScreen snapshot={{ ...screen, joinUrl: demoUrl + '#guest' }} content={content} />}
      {view === 'guest' && guest(room) && room.phase.name === 'lobby' && (
        <button className="demo-return" onClick={() => navigate(hostView)}>
          Go to Host to start the game
        </button>
      )}
    </div>
  )
}
export function App() {
  return (
    <CrashScreen>
      <LangProvider>
        <Rehearsal />
      </LangProvider>
    </CrashScreen>
  )
}
