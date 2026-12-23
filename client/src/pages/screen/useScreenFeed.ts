import { useEffect, useState } from 'react'
import { z } from 'zod'
import { RoomCodeSchema, type RoomCode, type ScreenSnapshot } from '../../../../shared/protocol'
import { createServerClock, getSocket } from '../../live/socket'

export interface Received {
  snap: ScreenSnapshot
  /** Server time minus local time when the snapshot arrived. */
  offset: number
}

export type Feed =
  | { status: 'resolving' }
  | { status: 'no-room' }
  | { status: 'watching'; room: RoomCode; connected: boolean; latest: Received | null }

const ConfigSchema = z.object({ roomCode: RoomCodeSchema })
const CONFIG_RETRY_MS = 3000

/**
 * Finds the room (`?room=` or /api/config), then watches it. The screen may be opened before the
 * server is up, so /api/config is retried until it answers. `screen:watch` is re-sent on every
 * connect because the server forgets watchers when the socket drops.
 */
export function useScreenFeed(enabled: boolean): Feed {
  const [room, setRoom] = useState<RoomCode | 'invalid' | null>(null)
  const [connected, setConnected] = useState(false)
  const [latest, setLatest] = useState<Received | null>(null)
  const [rejected, setRejected] = useState(false)

  useEffect(() => {
    if (!enabled) return
    const fromUrl = new URLSearchParams(window.location.search).get('room')
    if (fromUrl !== null) {
      const parsed = RoomCodeSchema.safeParse(fromUrl.trim())
      setRoom(parsed.success ? parsed.data : 'invalid')
      return
    }
    let stopped = false
    let timer: number | undefined
    const load = async () => {
      try {
        const res = await fetch('/api/config')
        const parsed = ConfigSchema.safeParse(await res.json())
        if (!parsed.success) throw new Error('bad config')
        if (!stopped) setRoom(parsed.data.roomCode)
      } catch {
        if (!stopped) timer = window.setTimeout(load, CONFIG_RETRY_MS)
      }
    }
    void load()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled || room === null || room === 'invalid') return
    const socket = getSocket()
    const watch = () => {
      setConnected(true)
      socket.emit('screen:watch', { room }, (ack) => setRejected(!ack.ok))
    }
    const lost = () => setConnected(false)
    const clock = createServerClock()
    const onSnapshot = (snap: ScreenSnapshot) => {
      if (snap.room !== room) return
      setRejected(false)
      setLatest({ snap, offset: clock.offset(snap.serverNow, Date.now()) })
    }
    socket.on('connect', watch)
    socket.on('disconnect', lost)
    socket.on('screen:snapshot', onSnapshot)
    if (socket.connected) watch()
    return () => {
      socket.off('connect', watch)
      socket.off('disconnect', lost)
      socket.off('screen:snapshot', onSnapshot)
    }
  }, [enabled, room])

  if (room === null) return { status: 'resolving' }
  if (room === 'invalid' || (rejected && !latest)) return { status: 'no-room' }
  return { status: 'watching', room, connected, latest }
}
