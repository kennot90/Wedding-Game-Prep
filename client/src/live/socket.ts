import { useEffect, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import type { ClientToServerEvents, ServerToClientEvents, Timer } from '../../../shared/protocol'

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>

let socket: GameSocket | null = null

/**
 * One connection per tab, same origin (Vite proxies /socket.io to the server in dev). It connects over plain HTTP
 * polling and then upgrades to a WebSocket, so a network that blocks or stalls WebSockets (some venue Wi-Fi,
 * proxies) still connects: a stalled WebSocket handshake would otherwise only ever retry the WebSocket.
 */
export function getSocket(): GameSocket {
  socket ??= io({ transports: ['polling', 'websocket'], reconnectionDelayMax: 3000 })
  return socket
}

const CLOCK_WINDOW_MS = 120_000

/**
 * Server time minus phone time, from the `serverNow` stamped on each snapshot.
 * A snapshot can arrive late but never early, and on a jammed connection (say, while a photo
 * downloads) it can be seconds late, which would make the countdown show time that is already gone.
 * So the least delayed recent snapshot wins: the largest `serverNow - receivedAt` of the last two minutes.
 */
export function createServerClock() {
  let samples: { at: number; offset: number }[] = []
  return {
    /** Records one snapshot and returns the best offset so far. */
    offset(serverNow: number, receivedAt: number): number {
      // A sample stamped after `receivedAt` predates a jump back in the phone's clock, so it no longer applies.
      samples = samples.filter((s) => s.at <= receivedAt && receivedAt - s.at < CLOCK_WINDOW_MS)
      samples.push({ at: receivedAt, offset: serverNow - receivedAt })
      return Math.max(...samples.map((s) => s.offset))
    },
  }
}

export function remainingMs(timer: Timer, offsetMs: number, localNow: number): number {
  switch (timer.kind) {
    case 'paused':
      return timer.remainingMs
    case 'running':
      return Math.max(timer.deadline - (localNow + offsetMs), 0)
    default: {
      const _exhaustive: never = timer
      return _exhaustive
    }
  }
}

/** Tracks whether the socket is connected, for a "reconnecting" banner. */
export function useConnected(s: GameSocket): boolean {
  const [connected, setConnected] = useState(s.connected)
  useEffect(() => {
    const on = () => setConnected(true)
    const off = () => setConnected(false)
    s.on('connect', on)
    s.on('disconnect', off)
    return () => {
      s.off('connect', on)
      s.off('disconnect', off)
    }
  }, [s])
  return connected
}

/** Re-renders every `intervalMs` while `active`, for countdowns. */
export function useNow(active: boolean, intervalMs = 200): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [active, intervalMs])
  return now
}
