import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  JoinKeySchema,
  type AnswerRequest,
  type JoinKey,
  type JoinRequest,
  type JoinResponse,
  type PlayerSnapshot,
  type PlayerToken,
  type RoomCode,
} from '../../../../shared/protocol'
import { defaultLanguages, LanguagesSchema, type Lang } from '../../../../shared/quiz'
import { submitOutcome, type SubmitOutcome } from '../../game/round'
import { createServerClock, getSocket, useConnected } from '../../live/socket'
import {
  forgetsToken,
  initialJoin,
  joinReducer,
  nameKey,
  parseConfigRoom,
  parseSaved,
  roomFromSearch,
  tokenKey,
  type Saved,
} from './join'

// One guest's live connection: find the room, join or rejoin, then follow the server's snapshots.

const JOIN_TIMEOUT_MS = 8000
const SUBMIT_TIMEOUT_MS = 6000
const LEAVE_TIMEOUT_MS = 4000

/** A snapshot plus the server-minus-phone clock offset measured when it arrived. */
export interface LiveSnapshot {
  snapshot: PlayerSnapshot
  offsetMs: number
}

/** What the round screen can ask of the server. Fixtures supply their own. */
export interface GuestActions {
  draft(req: AnswerRequest): void
  submit(req: AnswerRequest): Promise<SubmitOutcome>
}

export function useGuestSession(preferred: Lang) {
  const socket = getSocket()
  const connected = useConnected(socket)
  const [join, dispatch] = useReducer(joinReducer, initialJoin)
  const [live, setLive] = useState<LiveSnapshot | null>(null)
  const [available, setAvailable] = useState<Lang[]>(defaultLanguages)
  const languages = live?.snapshot.languages ?? available
  const lang = languages.includes(preferred) ? preferred : languages[0]
  const langRef = useRef(lang)
  langRef.current = lang
  const sentLang = useRef(lang)
  const [joinKey] = useState(newJoinKey)
  const joinRef = useRef(join)
  joinRef.current = join
  const visible = usePageVisible()
  /** The token of the last join sent, so a switch to another guest drops the old guest's last screen. */
  const lastToken = useRef<PlayerToken | null>(null)

  function handleJoinResponse(room: RoomCode, name: string, usedToken: PlayerToken | null, res: JoinResponse) {
    if (res.ok) {
      lastToken.current = res.token
      saveGuest(room, { token: res.token, name })
      dispatch({ type: 'join-ok', token: res.token })
      return
    }
    if (usedToken && forgetsToken(res.error)) forgetToken(room, usedToken)
    // The old game's last screen must not flash up after the guest joins the new one.
    if (res.error === 'new-game') setLive(null)
    dispatch({ type: 'join-failed', error: res.error })
  }

  function emitJoin(room: RoomCode, name: string, token: PlayerToken | null) {
    if (token && lastToken.current && token !== lastToken.current) setLive(null)
    if (token) lastToken.current = token
    const req: JoinRequest = token
      ? { room, name, lang: langRef.current, token }
      : { room, name, lang: langRef.current, joinKey }
    sentLang.current = req.lang
    socket.timeout(JOIN_TIMEOUT_MS).emit('player:join', req, (err, res) => {
      if (err) dispatch({ type: 'join-failed', error: 'timeout' })
      else handleJoinResponse(room, name, token, res)
    })
  }

  // Find the room: ?room= from the QR code, else the server's configured room.
  useEffect(() => {
    if (join.step !== 'finding-room') return
    const fromUrl = roomFromSearch(window.location.search)
    let cancelled = false
    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (cancelled) return
        const room = fromUrl ?? parseConfigRoom(body)
        const options = LanguagesSchema.safeParse(
          body && typeof body === 'object' && 'languages' in body ? body.languages : null,
        )
        setAvailable(options.success ? options.data : defaultLanguages)
        dispatch(room ? { type: 'room-found', room, saved: readSaved(room) } : { type: 'room-missing' })
      })
      .catch(() => {
        if (!cancelled)
          dispatch(
            fromUrl ? { type: 'room-found', room: fromUrl, saved: readSaved(fromUrl) } : { type: 'room-missing' },
          )
      })
    return () => {
      cancelled = true
    }
  }, [join.step])

  // After "Play here" the socket is idle (the server let go of it), so open it again.
  useEffect(() => {
    if (join.step === 'joining' && !socket.active) socket.connect()
  }, [join])

  // A server-side disconnect means another tab of this guest took over: stay quiet until the guest is back here, and
  // drop this tab's last screen, which the other tab has moved on from (a pin placed there, an answer locked there).
  // Any other disconnect is a new socket the server does not know yet, so the token is presented again.
  useEffect(() => {
    const onDisconnect = (reason: string) => {
      if (reason !== 'io server disconnect') return dispatch({ type: 'connection-lost' })
      setLive(null)
      dispatch({ type: 'replaced' })
    }
    socket.on('disconnect', onDisconnect)
    return () => {
      socket.off('disconnect', onDisconnect)
    }
  }, [socket])

  // Back to this tab (unlock, tab switch, Back from another site): play here, as whoever this phone last joined as.
  // The network coming back only reopens a socket that has stopped trying; it never takes the guest from a window
  // beside this one (split view).
  useEffect(() => {
    const shown = () => {
      if (document.visibilityState !== 'visible') return
      const current = joinRef.current
      dispatch({ type: 'play-here', saved: 'room' in current ? readSaved(current.room) : null })
      if (current.step !== 'elsewhere' && !socket.active) socket.connect()
    }
    const online = () => {
      if (joinRef.current.step !== 'elsewhere' && !socket.active) socket.connect()
    }
    document.addEventListener('visibilitychange', shown)
    window.addEventListener('pageshow', shown)
    window.addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', shown)
      window.removeEventListener('pageshow', shown)
      window.removeEventListener('online', online)
    }
  }, [socket])

  // Join once per attempt. StrictMode runs effects twice; a second token-less join would add a second guest.
  // A rejoin waits until the tab is shown: a background tab that reloads or reconnects must not take the guest from
  // the tab they are looking at.
  const emittedFor = useRef<typeof join | null>(null)
  useEffect(() => {
    if (join.step !== 'joining' || !connected || emittedFor.current === join) return
    if (join.token && !visible) return
    emittedFor.current = join
    emitJoin(join.room, join.name, join.token)
  }, [join, connected, visible])

  useEffect(() => {
    const clock = createServerClock()
    const onSnapshot = (snapshot: PlayerSnapshot) =>
      setLive({ snapshot, offsetMs: clock.offset(snapshot.serverNow, Date.now()) })
    socket.on('player:snapshot', onSnapshot)
    return () => {
      socket.off('player:snapshot', onSnapshot)
    }
  }, [socket])

  useEffect(() => {
    if (join.step !== 'joined' || sentLang.current === lang) return
    sentLang.current = lang
    // Volatile: if offline, the rejoin on reconnect carries the language anyway.
    socket.volatile.emit('player:lang', { lang })
  }, [join.step, lang])

  const actions = useMemo<GuestActions>(
    () => ({
      // Volatile so stale pin moves are dropped while offline, not replayed before the rejoin.
      draft: (req) => socket.volatile.emit('player:draft', req),
      submit: (req) =>
        new Promise((resolve) => {
          socket.timeout(SUBMIT_TIMEOUT_MS).emit('player:submit', req, (err, res) => {
            // The server does not know this socket as the guest (a missed rejoin): present the token again, so the
            // held answer's retry lands instead of being refused forever.
            if (res && !res.ok && res.error === 'not-joined') dispatch({ type: 'connection-lost' })
            resolve(submitOutcome(err !== null, res))
          })
        }),
    }),
    [socket],
  )

  /** Leaves at once even if the ack is lost: the guest asked to go, and the server drops an idle socket anyway. */
  function leave() {
    if ((join.step !== 'joined' && join.step !== 'joining') || !join.token) return
    socket.timeout(LEAVE_TIMEOUT_MS).emit('player:leave', () => {})
    forgetToken(join.room, join.token)
    setLive(null)
    dispatch({ type: 'left' })
  }

  /** "Play here instead": as whoever this phone last joined as, like showing the tab. */
  function playHere() {
    if (join.step === 'elsewhere') dispatch({ type: 'play-here', saved: readSaved(join.room) })
  }

  return { join, dispatch, live, connected, actions, leave, playHere, languages }
}

/** Whether the page is in front, kept current; a tab switch or a locked phone hides it. */
function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pageshow', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pageshow', update)
    }
  }, [])
  return visible
}

function newJoinKey(): JoinKey {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return JoinKeySchema.parse(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''))
}

function readSaved(room: RoomCode): Saved | null {
  try {
    return parseSaved(localStorage.getItem(tokenKey(room)), localStorage.getItem(nameKey(room)))
  } catch {
    return null
  }
}

function saveGuest(room: RoomCode, saved: { token: PlayerToken; name: string }) {
  try {
    localStorage.setItem(tokenKey(room), saved.token)
    localStorage.setItem(nameKey(room), saved.name)
  } catch {
    // Private browsing can block storage. The guest stays joined until the tab closes.
  }
}

/** The name stays so the form is prefilled next time. A token another tab has saved since is not this one's to drop. */
function forgetToken(room: RoomCode, token: PlayerToken) {
  try {
    if (localStorage.getItem(tokenKey(room)) === token) localStorage.removeItem(tokenKey(room))
  } catch {
    // Nothing stored, nothing to forget.
  }
}
