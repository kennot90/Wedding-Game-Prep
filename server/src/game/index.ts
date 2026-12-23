import type { Router } from 'express'
import type { Server } from 'socket.io'
import type { ClientToServerEvents, RoomCode, ServerToClientEvents } from '../../../shared/protocol'
import type { Quiz } from '../../../shared/quiz'
import type { AdminAuth } from '../auth'
import type { Config } from '../config'
import { trackAllIn } from './answers'
import { nextAutoStep, runDue } from './auto'
import { quizMedia } from './media'
import type { Change, Room } from './model'
import { adminSnapshot, playerSnapshot, screenSnapshot } from './snapshots'
import { replaceQuiz } from './room'
import { registerSockets, roleRoom } from './sockets'
import { loadRooms, saveQuiz, saveRooms } from './storage'

export interface GameDeps {
  io: Server<ClientToServerEvents, ServerToClientEvents>
  config: Config
  auth: AdminAuth
}

export interface Game {
  mediaRouter: Router
  /** The host's room, which the quiz editor reads and changes. */
  hostRoom(): Room
  /** Lobby only. Saves quiz.json and the game state before returning, so a restart loads the new quiz. */
  replaceQuiz(quiz: Quiz): Change
}

export function registerGame(deps: GameDeps): Game {
  const { io, config } = deps
  const rooms = loadRooms(config, Date.now())
  const deadlines = new Map<RoomCode, ReturnType<typeof setTimeout>>()
  const broadcasts = new Map<RoomCode, ReturnType<typeof setTimeout>>()
  const lastBroadcast = new Map<RoomCode, number>()
  let persistence: ReturnType<typeof setTimeout> | undefined
  let closed = false
  function persist() {
    persistence = undefined
    try {
      saveRooms(config, rooms.values(), Date.now())
    } catch (error) {
      console.error('Game state could not be saved', error)
    }
  }
  function refresh(room: Room) {
    if (closed || broadcasts.has(room.code)) return
    const delay = Math.max(0, 200 - (Date.now() - (lastBroadcast.get(room.code) ?? 0)))
    const timer = setTimeout(() => {
      broadcasts.delete(room.code)
      const latest = rooms.get(room.code)
      if (!latest) return
      const now = Date.now()
      lastBroadcast.set(room.code, now)
      for (const player of latest.players)
        if (player.presence.kind === 'online')
          io.to(roleRoom(room.code, `player:${player.id}`)).emit('player:snapshot', playerSnapshot(latest, player, now))
      io.to(roleRoom(room.code, 'screen')).emit('screen:snapshot', screenSnapshot(latest, config.publicUrl, now))
      io.to(roleRoom(room.code, 'admin')).emit('admin:snapshot', adminSnapshot(latest, config.publicUrl, now))
    }, delay)
    timer.unref()
    broadcasts.set(room.code, timer)
  }
  function arm(room: Room) {
    clearTimeout(deadlines.get(room.code))
    deadlines.delete(room.code)
    // Every change re-arms, so a submit, disconnect, kick or leave that leaves everyone answered brings the
    // reveal forward, and a manual Next, pause or new timing replaces the pending automatic step.
    const step = nextAutoStep(room)
    if (closed || step === null) return
    const timer = setTimeout(
      () => {
        const latest = rooms.get(room.code)
        if (!latest) return
        const next = runDue(latest, Date.now())
        if (next === latest) arm(latest)
        else changed(next)
      },
      Math.max(0, step.at - Date.now()),
    )
    timer.unref()
    deadlines.set(room.code, timer)
  }
  function changed(next: Room) {
    if (closed) return
    const room = trackAllIn(next, Date.now())
    rooms.set(room.code, room)
    arm(room)
    refresh(room)
    if (!persistence) {
      persistence = setTimeout(persist, 500)
      persistence.unref()
    }
  }
  registerSockets(deps, rooms, changed, refresh)
  for (const room of rooms.values()) arm(room)
  // Checkpoint the clocks even when no guest moves a pin, so recovery loses at most one second.
  const checkpoint = setInterval(() => {
    if ([...rooms.values()].some((room) => nextAutoStep(room) !== null) && !persistence) persist()
  }, 1000)
  checkpoint.unref()
  io.httpServer?.once('close', () => {
    closed = true
    clearInterval(checkpoint)
    clearTimeout(persistence)
    for (const timer of deadlines.values()) clearTimeout(timer)
    for (const timer of broadcasts.values()) clearTimeout(timer)
    persist()
  })
  function hostRoom() {
    const room = rooms.get(config.roomCode)
    if (!room) throw new Error(`Room ${config.roomCode} is missing`)
    return room
  }
  return {
    mediaRouter: quizMedia(config, deps.auth, () => rooms.values()),
    hostRoom,
    replaceQuiz(quiz) {
      // One synchronous step, so a "Start game" tap cannot land between the check and the save.
      const result = replaceQuiz(hostRoom(), quiz)
      if (!result.ok) return result
      saveQuiz(config, quiz)
      changed(result.room)
      clearTimeout(persistence)
      persist()
      return result
    },
  }
}
