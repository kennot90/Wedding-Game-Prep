import { useEffect, useRef, useState } from 'react'
import {
  AdminTokenSchema,
  type AdminCommand,
  type AdminSnapshot,
  type AdminToken,
  type Ack,
} from '../../../../shared/protocol'
import { createServerClock, type GameSocket } from '../../live/socket'
import { s } from './strings'

// The admin's socket plumbing: login, token storage, the snapshot feed and commands.

const TOKEN_KEY = 'admin-token'
const ACK_TIMEOUT_MS = 8000

/** The latest snapshot plus the server-minus-local clock offset measured when it arrived. */
export interface Feed {
  snapshot: AdminSnapshot
  offsetMs: number
}

export type SendCommand = (command: AdminCommand) => Promise<Ack>

export type LoginError = 'wrong-password' | 'locked' | 'no-server' | 'session-ended'

export function readToken(): AdminToken | null {
  try {
    const parsed = AdminTokenSchema.safeParse(window.sessionStorage.getItem(TOKEN_KEY))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function storeToken(token: AdminToken | null): void {
  try {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token)
    else window.sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage can be blocked. The login still holds until the page reloads.
  }
}

export function login(
  socket: GameSocket,
  password: string,
): Promise<{ ok: true; token: AdminToken } | { ok: false; error: LoginError }> {
  return new Promise((resolve) => {
    socket.timeout(ACK_TIMEOUT_MS).emit('admin:auth', { password }, (err, res) => {
      if (err) return resolve({ ok: false, error: 'no-server' })
      if (!res.ok) return resolve({ ok: false, error: res.error })
      const token = AdminTokenSchema.safeParse(res.token)
      resolve(token.success ? { ok: true, token: token.data } : { ok: false, error: 'no-server' })
    })
  })
}

/**
 * Subscribes with `admin:watch` on every (re)connect. An explicit rejection means the token is dead
 * (wrong or the server restarted), so `onRejected` sends the host back to login. A timeout does not:
 * the socket is just flaky and the next reconnect tries again.
 */
export function useAdminFeed(socket: GameSocket, token: AdminToken, onRejected: () => void): Feed | null {
  const [feed, setFeed] = useState<Feed | null>(null)
  const rejected = useRef(onRejected)
  rejected.current = onRejected

  useEffect(() => {
    const watch = () => {
      socket.timeout(ACK_TIMEOUT_MS).emit('admin:watch', { token }, (err, res) => {
        if (!err && !res.ok) rejected.current()
      })
    }
    const clock = createServerClock()
    const onSnapshot = (snapshot: AdminSnapshot) =>
      setFeed({ snapshot, offsetMs: clock.offset(snapshot.serverNow, Date.now()) })
    socket.on('connect', watch)
    socket.on('admin:snapshot', onSnapshot)
    if (socket.connected) watch()
    return () => {
      socket.off('connect', watch)
      socket.off('admin:snapshot', onSnapshot)
    }
  }, [socket, token])

  return feed
}

export function sendCommand(socket: GameSocket, token: AdminToken, command: AdminCommand): Promise<Ack> {
  // Never let a command queue up while offline and fire minutes later in a different phase.
  if (!socket.connected) return Promise.resolve({ ok: false, error: s.offline })
  return new Promise((resolve) => {
    socket.timeout(ACK_TIMEOUT_MS).emit('admin:command', { token, command }, (err, res) => {
      resolve(err ? { ok: false, error: s.timedOut } : res)
    })
  })
}
