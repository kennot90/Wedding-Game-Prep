import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { Timer } from '../../../shared/protocol'
import { StoredQuizSchema, type Quiz } from '../../../shared/quiz'
import type { Config } from '../config'
import { sampleQuiz } from '../sampleQuiz'
import { RoomSchema, type Room } from './model'
import { createRoom } from './room'
import { isWaiting, waitSec } from './wait'

const SavedSchema = z.object({ version: z.literal(1), savedAt: z.number(), rooms: z.array(RoomSchema) })
export function loadRooms(config: Config, now: number) {
  const quizFile = path.join(config.contentDir, 'quiz.json')
  const quiz = existsSync(quizFile) ? StoredQuizSchema.parse(JSON.parse(readFileSync(quizFile, 'utf8'))) : sampleQuiz
  const stateFile = path.join(config.dataDir, 'game-state.json')
  if (!existsSync(stateFile)) return new Map([[config.roomCode, createRoom(config.roomCode, quiz)]])
  const saved = SavedSchema.parse(JSON.parse(readFileSync(stateFile, 'utf8')))
  const rooms = new Map(
    saved.rooms.map((room): [Room['code'], Room] => {
      const differs = room.code === config.roomCode && JSON.stringify(room.quiz) !== JSON.stringify(quiz)
      // A lobby has no answers yet, so it simply takes the newer quiz.json (an edit saved just before a crash).
      if (differs && room.phase.name !== 'lobby')
        throw new Error('Saved game quiz differs from quiz.json; archive game-state.json before changing the quiz')
      const phase = restoredPhase(room, saved.savedAt, now)
      return [
        room.code,
        {
          ...room,
          quiz: differs ? quiz : room.quiz,
          phase,
          players: room.players.map((p) => ({
            ...p,
            presence: p.presence.kind === 'online' ? { kind: 'offline' } : p.presence,
          })),
        },
      ]
    }),
  )
  if (!rooms.has(config.roomCode)) rooms.set(config.roomCode, createRoom(config.roomCode, quiz))
  return rooms
}

/**
 * Clocks pick up where the save left off: a question or an auto-run wait keeps the time it had left, and a
 * break keeps how long its photos had been up. Everyone comes back offline, so a pending early reveal is
 * dropped and re-earned once guests return.
 */
function restoredPhase(room: Room, savedAt: number, now: number): Room['phase'] {
  const phase = room.phase
  const left = (deadline: number) => now + Math.max(0, deadline - savedAt)
  if (phase.name === 'question')
    return phase.timer.kind === 'running'
      ? { name: phase.name, index: phase.index, timer: { kind: 'running', deadline: left(phase.timer.deadline) } }
      : phase
  if (!isWaiting(phase)) return phase
  const restored = { ...phase, wait: restoredWait(phase.wait, waitSec(phase, room.auto, room.quiz), left, now) }
  return restored.name === 'break' ? { ...restored, since: now - Math.max(0, savedAt - restored.since) } : restored
}

/** A save from before auto-run has no wait, so one starts now. */
function restoredWait(wait: Timer | undefined, sec: number | null, left: (deadline: number) => number, now: number) {
  if (wait === undefined) return sec === null ? undefined : { kind: 'running' as const, deadline: now + sec * 1000 }
  return wait.kind === 'running' ? { kind: 'running' as const, deadline: left(wait.deadline) } : wait
}

/** Written whole and renamed into place, so a crash mid-write never leaves a half quiz. */
export function saveQuiz(config: Config, quiz: Quiz) {
  mkdirSync(config.contentDir, { recursive: true })
  const destination = path.join(config.contentDir, 'quiz.json')
  const temporary = `${destination}.tmp`
  writeFileSync(temporary, JSON.stringify(quiz, null, 2) + '\n')
  renameSync(temporary, destination)
}

export function saveRooms(config: Config, rooms: Iterable<Room>, now: number) {
  mkdirSync(config.dataDir, { recursive: true, mode: 0o700 })
  const destination = path.join(config.dataDir, 'game-state.json')
  const temporary = `${destination}.tmp`
  writeFileSync(temporary, JSON.stringify({ version: 1, savedAt: now, rooms: [...rooms] }), { mode: 0o600 })
  renameSync(temporary, destination)
}
