// Base admin styles first, so component stylesheets imported below can refine them.
import './admin.css'
import './login.css'
import { useCallback, useState } from 'react'
import type { AdminToken } from '../../../../shared/protocol'
import { getSocket, useConnected } from '../../live/socket'
import { useFixture } from '../../live/useFixture'
import { HostControls, type Connection } from './HostControls'
import { navigate, useNavigation } from './navigation'
import { SlideshowEditor, type DemoSlides } from './slideshow/SlideshowEditor'
import { Login } from './Login'
import { PhotoTools } from './PhotoTools'
import { readToken, sendCommand, storeToken, useAdminFeed, type LoginError, type SendCommand, type Feed } from './live'
import { QuizEditor } from './quiz/QuizEditor'
import { q } from './quiz/strings'
import { SeatingPlanner } from './seating/SeatingPlanner'
import { sp } from './seating/strings'
import { s } from './strings'

/** `/admin`: the host's control page. `?fixture=<stage>` in dev renders sample data and skips login. */
export function AdminPage() {
  const fixtureRequested = import.meta.env.DEV && new URLSearchParams(window.location.search).has('fixture')
  return fixtureRequested ? <FixtureAdmin /> : <LiveAdmin />
}

const fixtureSend: SendCommand = () => new Promise((resolve) => window.setTimeout(() => resolve({ ok: true }), 500))

function FixtureAdmin() {
  const snapshot = useFixture((f, stage) => f.adminFixture(stage))
  if (!snapshot) return <Splash text={s.loadingSample} />
  return <HostControls feed={{ snapshot, offsetMs: 0 }} connection="fixture" send={fixtureSend} onLogout={null} />
}

type Session = { kind: 'login'; error: LoginError | null } | { kind: 'authed'; token: AdminToken }

function LiveAdmin() {
  const [session, setSession] = useState<Session>(() => {
    const token = readToken()
    return token ? { kind: 'authed', token } : { kind: 'login', error: null }
  })
  const socket = getSocket()

  const enter = (token: AdminToken) => {
    storeToken(token)
    setSession({ kind: 'authed', token })
  }
  const leave = useCallback((error: LoginError | null) => {
    storeToken(null)
    setSession({ kind: 'login', error })
  }, [])

  switch (session.kind) {
    case 'login':
      return <Login socket={socket} initialError={session.error} onToken={enter} />
    case 'authed':
      return <AuthedAdmin key={session.token} token={session.token} onLeave={leave} />
    default: {
      const _exhaustive: never = session
      return _exhaustive
    }
  }
}

function AuthedAdmin({ token, onLeave }: { token: AdminToken; onLeave: (error: LoginError | null) => void }) {
  const socket = getSocket()
  const navigation = useNavigation()
  const connected = useConnected(socket)
  const feed = useAdminFeed(socket, token, () => onLeave('session-ended'))
  const send = useCallback<SendCommand>((command) => sendCommand(socket, token, command), [socket, token])
  const connection: Connection = connected ? 'live' : 'reconnecting'

  if (!feed) return <Splash text={connected ? s.connWaiting : s.connReconnecting} onLogout={() => onLeave(null)} />
  return (
    <AdminWorkspace
      navigation={navigation}
      token={token}
      feed={feed}
      connection={connection}
      send={send}
      onLogout={() => onLeave(null)}
    />
  )
}

export function AdminWorkspace({
  navigation,
  token,
  feed,
  connection,
  send,
  onLogout,
  openScreen,
  demoSlides,
}: {
  demoSlides?: DemoSlides
  token: AdminToken
  navigation: ReturnType<typeof useNavigation>
  feed: Feed
  connection: Connection
  send: SendCommand
  onLogout: (() => void) | null
  openScreen?: () => void
}) {
  const { host, seating } = navigation
  const tab = host === 'room' ? 'seating' : host

  // Editors stay mounted, so switching tabs never throws away an unsaved quiz draft.
  return (
    <div className="admin-shell">
      <nav className="admin-tabs" aria-label={s.pageTitle}>
        <button type="button" aria-pressed={tab === 'host'} onClick={() => navigate('host')}>
          {q.tabHost}
        </button>
        <button type="button" aria-pressed={tab === 'quiz'} onClick={() => navigate('quiz')}>
          {q.tabQuiz}
        </button>
        <button type="button" aria-pressed={tab === 'slideshow'} onClick={() => navigate('slideshow')}>
          Slideshow
        </button>
        <button type="button" aria-pressed={tab === 'seating'} onClick={() => navigate(seating)}>
          {sp.tab}
        </button>
        <button type="button" aria-pressed={tab === 'photos'} onClick={() => navigate('photos')}>
          Photo tools
        </button>
      </nav>
      {tab === 'photos' && (
        <div className="admin admin-shell__view">
          <PhotoTools />
        </div>
      )}
      <div className="admin-shell__view" hidden={tab !== 'host'}>
        <HostControls feed={feed} connection={connection} send={send} onLogout={onLogout} openScreen={openScreen} />
      </div>
      <div className="admin admin-shell__view" hidden={tab !== 'quiz'}>
        <main className="qe-page">
          <section className="admin-card" aria-labelledby="qe-title">
            <h2 id="qe-title" className="admin-card__title">
              {q.title}
            </h2>
            <p className="admin-muted qe-lead">{q.lead}</p>
            <QuizEditor token={token} editable={feed.snapshot.stage.name === 'lobby'} />
          </section>
        </main>
      </div>
      <div className="admin admin-shell__view" hidden={tab !== 'slideshow'}>
        <SlideshowEditor
          active={tab === 'slideshow' && navigation.view === 'host'}
          demo={demoSlides}
          token={token}
          snapshot={feed.snapshot}
        />
      </div>
      <div className="admin admin-shell__view" hidden={tab !== 'seating'}>
        <SeatingPlanner token={token} view={seating} />
      </div>
    </div>
  )
}

function Splash({ text, onLogout }: { text: string; onLogout?: () => void }) {
  return (
    <div className="admin admin-splash">
      <div className="admin-splash__card" role="status">
        <span className="admin-spinner" aria-hidden="true" />
        <p>{text}</p>
        {onLogout && (
          <button type="button" className="admin-btn admin-btn--quiet" onClick={onLogout}>
            {s.logout}
          </button>
        )}
      </div>
    </div>
  )
}
