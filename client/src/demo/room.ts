import { answer, trackAllIn } from '../../../server/src/game/answers'
import { nextAutoStep, runDue } from '../../../server/src/game/auto'
import { isActive, type Change, type Room } from '../../../server/src/game/model'
import { command, createRoom, join, leave, replaceQuiz } from '../../../server/src/game/room'
import { sampleQuiz } from '../../../server/src/sampleQuiz'
import {
  AdminTokenSchema,
  PlayerIdSchema,
  PlayerTokenSchema,
  RoomCodeSchema,
  type Ack,
  type AdminCommand,
  type AnswerRequest,
} from '../../../shared/protocol'
import type { Lang, Quiz } from '../../../shared/quiz'
import { SeatingPlanSchema, type SeatingPlan } from '../../../shared/seating'

// A single browser tab owns a single rehearsal. All game transitions and scoring come from the Docker server.
export const demoToken = AdminTokenSchema.parse('browser-rehearsal')
const code = RoomCodeSchema.parse('1234')
let current = createRoom(code, sampleQuiz)
let serial = 0
const listeners = new Set<() => void>()
let timer: number | undefined

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function getRoom() {
  return current
}
export function guest(room: Room) {
  return room.players.find((p) => isActive(p) && p.presence.kind === 'online' && p.presence.socketId === 'guest')
}

function publish(room: Room) {
  const now = Date.now()
  current = trackAllIn(room, now)
  window.clearTimeout(timer)
  const step = nextAutoStep(current)
  if (step) timer = window.setTimeout(() => publish(runDue(current, Date.now())), Math.max(1, step.at - now))
  listeners.forEach((listener) => listener())
}
function apply(change: Change): Ack {
  if (!change.ok) return change
  publish(change.room)
  return { ok: true }
}

export function enter(name: string, lang: Lang) {
  if (guest(current)) return
  const id = String(++serial)
  apply(
    join(
      current,
      { room: code, name, lang },
      {
        id: PlayerIdSchema.parse(id),
        token: PlayerTokenSchema.parse('browser-rehearsal-' + id),
        socketId: 'guest',
      },
      Date.now(),
    ),
  )
}
export function leaveGame() {
  apply(leave(current, 'guest'))
}
export function send(cmd: AdminCommand): Ack {
  return apply(command(current, cmd, Date.now()))
}
export function respond(request: AnswerRequest, submit: boolean) {
  const player = guest(current)
  return player && apply(answer(current, player.id, request, submit, Date.now())).ok ? 'ok' : 'rejected'
}

let quizVersion = 0
export function readQuiz() {
  return { ok: true, quiz: current.quiz, version: String(quizVersion) } as const
}
export function writeQuiz(quiz: Quiz) {
  const change = replaceQuiz(current, quiz)
  if (!change.ok) return null
  quizVersion++
  publish(change.room)
  return readQuiz()
}

let plan = SeatingPlanSchema.parse({
  tables: [
    { id: 'one', name: 'Table 1', seats: 10 },
    { id: 'two', name: 'Table 2', seats: 10, shape: 'rectangle', rotation: 30 },
  ],
  fixtures: [
    { id: 'stage', label: 'Stage', at: { x: 50, y: 10 } },
    { id: 'entrance', label: 'Entrance', at: { x: 50, y: 60 } },
  ],
  guests: ['Alex Tan', 'Sam Lee', '林小雨', 'Jamie Lim', 'Taylor Wong', 'Jordan Chen', 'မေသက်'].map((name, i) => ({
    id: String(i + 1),
    name,
    seat: i === 5 ? null : { tableId: i < 3 ? 'one' : 'two', number: i === 6 ? 3 : (i % 3) + 1 },
  })),
})
let planVersion = 0
export function readPlan() {
  return { ok: true, plan, version: String(planVersion) } as const
}
export function writePlan(next: SeatingPlan) {
  plan = SeatingPlanSchema.parse(next)
  planVersion++
  return readPlan()
}
