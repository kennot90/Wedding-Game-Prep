import { stageKey, type AdminCommand } from '../../../shared/protocol'
import { revealAt, timeout } from './answers'
import type { Room } from './model'
import { command } from './room'
import { autoWait } from './wait'

// The game running itself: a question ends at its deadline (or a beat after everyone answers), and with
// auto-run on, each later stage moves on once its wait is over. index.ts arms one timer for `at`.

export type AutoStep =
  | { kind: 'reveal'; at: number }
  /** Carries the stage it was planned for, so it can never land on a stage the host has already moved past. */
  | { kind: 'next'; at: number; command: Extract<AdminCommand, { type: 'next' }> }

/** What the server does next by itself, and when; null while it waits for the host (or a pause). */
export function nextAutoStep(room: Room): AutoStep | null {
  if (room.phase.name === 'question') {
    const at = revealAt(room)
    return at === null ? null : { kind: 'reveal', at }
  }
  const wait = autoWait(room)
  return wait?.kind === 'running'
    ? { kind: 'next', at: wait.deadline, command: { type: 'next', from: stageKey(room.phase) } }
    : null
}

/** The room after any step that is due by `now`; the same room if none is. */
export function runDue(room: Room, now: number): Room {
  const step = nextAutoStep(room)
  if (step === null || now < step.at) return room
  switch (step.kind) {
    case 'reveal':
      return timeout(room, now)
    case 'next': {
      const moved = command(room, step.command, now)
      return moved.ok ? moved.room : room
    }
    default: {
      const exhaustive: never = step
      return exhaustive
    }
  }
}
