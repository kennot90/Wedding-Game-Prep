import { describe, expect, it } from 'vitest'
import {
  AdminCommandSchema,
  DEFAULT_AUTO,
  JoinRequestSchema,
  podiumDone,
  PRIZE_PLACES,
  PlayerIdSchema,
  PlayerTokenSchema,
  RoomCodeSchema,
  stageKey,
  type AutoSettings,
} from '../../../shared/protocol'
import { sampleQuiz } from '../sampleQuiz'
import { nextAutoStep, runDue } from './auto'
import { RoomSchema, type Change, type Room } from './model'
import { command, createRoom, join } from './room'
import { playerSnapshot, snapshotsFor } from './snapshots'

// sampleQuiz: one practice round (index 0), then scored rounds 1–5 (indexes 1–5). Indexes 2 and 5 are
// multiple choice, the rest map rounds.
const code = RoomCodeSchema.parse('1234')
const fast: AutoSettings = {
  on: true,
  revealSec: 15,
  mapRevealSec: 25,
  practiceSec: 6,
  leaderboardSec: 10,
  podiumStepSec: 5,
  breakSec: 30,
  breakAfter: [3],
}

function ok(result: Change) {
  if (!result.ok) throw new Error(result.error)
  return result.room
}

/** The sample quiz with its practice round scored, for timing tests that start from question 0. */
const allScored = { ...sampleQuiz, questions: sampleQuiz.questions.map((q) => ({ ...q, practice: false })) }

function startedRoom(auto: AutoSettings = fast, quiz = sampleQuiz) {
  const room = ok(
    join(
      createRoom(code, quiz, auto),
      JoinRequestSchema.parse({ room: code, name: 'Guest', lang: 'en' }),
      {
        id: PlayerIdSchema.parse('player-1'),
        token: PlayerTokenSchema.parse('token-1'.padEnd(20, 'x')),
        socketId: 'socket-1',
      },
      0,
    ),
  )
  return ok(command(room, { type: 'start' }, 1000))
}

/** Runs the server's automatic steps alone from `now`, as the armed timer would, and lists each stage. */
function runAlone(room: Room, now: number, until: (room: Room) => boolean) {
  const keys = [stageKey(room.phase)]
  let at = now
  for (let guard = 0; guard < 100 && !until(room); guard++) {
    const step = nextAutoStep(room)
    if (!step) break
    at = Math.max(at, step.at)
    room = runDue(room, at)
    keys.push(stageKey(room.phase))
  }
  return { room, keys, at }
}

const next = (room: Room, now: number) => command(room, { type: 'next', from: stageKey(room.phase) }, now)

describe('auto-run', () => {
  it('plays from Start to the final podium place with no host taps, a photo break after scored round 3', () => {
    const { room, keys } = runAlone(
      startedRoom(),
      1000,
      (r) => r.phase.name === 'podium' && podiumDone(r.phase.revealed),
    )
    expect(keys).toEqual([
      'question:0',
      'reveal:0',
      'leaderboard:0',
      'question:1',
      'reveal:1',
      'leaderboard:1',
      'question:2',
      'reveal:2',
      'leaderboard:2',
      'question:3',
      'reveal:3',
      'leaderboard:3',
      'break:3',
      'question:4',
      'reveal:4',
      'leaderboard:4',
      'question:5',
      'reveal:5',
      'podium:0',
      'podium:1',
      'podium:2',
      'podium:3',
      'podium:4',
      'podium:5',
    ])
    expect(nextAutoStep(room)).toBeNull()
  })

  it('waits mapRevealSec, leaderboardSec, revealSec, breakSec and podiumStepSec after each stage begins', () => {
    // Question 0 is a map round, so its reveal waits mapRevealSec.
    let room = ok(command(startedRoom(fast, allScored), { type: 'next', from: 'question:0' }, 5000))
    expect(nextAutoStep(room)).toEqual({ kind: 'next', at: 30_000, command: { type: 'next', from: 'reveal:0' } })
    expect(runDue(room, 29_999)).toBe(room)
    room = runDue(room, 30_000)
    expect(room.phase.name).toBe('leaderboard')
    expect(nextAutoStep(room)?.at).toBe(40_000)
    // Question 2 is multiple choice: its reveal waits revealSec.
    const choice = runAlone(room, 40_000, (r) => r.phase.name === 'reveal' && r.phase.index === 2)
    expect(sampleQuiz.questions[2]?.kind).toBe('choice')
    expect(nextAutoStep(choice.room)?.at).toBe(choice.at + 15_000)
    const atBreak = runAlone(choice.room, choice.at, (r) => r.phase.name === 'break')
    expect(atBreak.room.phase).toMatchObject({ name: 'break', index: 2, since: atBreak.at })
    expect(nextAutoStep(atBreak.room)?.at).toBe(atBreak.at + 30_000)
    const podium = runAlone(atBreak.room, atBreak.at, (r) => r.phase.name === 'podium')
    expect(nextAutoStep(podium.room)?.at).toBe(podium.at + 5000)
    // Every place steps on by itself, and the last one waits for nobody.
    for (let revealed = 1; revealed <= PRIZE_PLACES; revealed++) {
      const step = runAlone(podium.room, podium.at, (r) => r.phase.name === 'podium' && r.phase.revealed === revealed)
      expect(step.at).toBe(podium.at + revealed * 5000)
    }
  })

  it('a map reveal waits mapRevealSec, a choice reveal revealSec, whichever is longer', () => {
    const at = (auto: AutoSettings, index: number) => {
      const reveal = runAlone(startedRoom(auto), 1000, (r) => r.phase.name === 'reveal' && r.phase.index === index)
      return (nextAutoStep(reveal.room)?.at ?? 0) - reveal.at
    }
    expect(sampleQuiz.questions.map((q) => q.kind)).toEqual(['map', 'map', 'choice', 'map', 'map', 'choice'])
    expect(at(fast, 1)).toBe(25_000)
    expect(at(fast, 2)).toBe(15_000)
    expect(at({ ...fast, revealSec: 40, mapRevealSec: 8 }, 1)).toBe(8000)
    expect(at({ ...fast, revealSec: 40, mapRevealSec: 8 }, 5)).toBe(40_000)
    expect(at(DEFAULT_AUTO, 1)).toBe(30_000)
    expect(at(DEFAULT_AUTO, 2)).toBe(10_000)
  })

  it('a practice round is a quick warm-up: its answer and the card after it each wait practiceSec', () => {
    expect(sampleQuiz.questions[0]?.practice).toBe(true)
    const reveal = runAlone(startedRoom(), 1000, (r) => r.phase.name === 'reveal' && r.phase.index === 0)
    expect((nextAutoStep(reveal.room)?.at ?? 0) - reveal.at).toBe(6000)
    const card = runAlone(reveal.room, reveal.at, (r) => r.phase.name === 'leaderboard' && r.phase.index === 0)
    expect((nextAutoStep(card.room)?.at ?? 0) - card.at).toBe(6000)
    // The first scored round's answer is back to the full time.
    const scored = runAlone(card.room, card.at, (r) => r.phase.name === 'reveal' && r.phase.index === 1)
    expect((nextAutoStep(scored.room)?.at ?? 0) - scored.at).toBe(25_000)
  })

  it('counts scored rounds for breaks: practice rounds never trigger one, and none follows the last round', () => {
    const breaks = (breakAfter: number[]) =>
      runAlone(startedRoom({ ...fast, breakAfter }), 1000, (r) => r.phase.name === 'podium').keys.filter((k) =>
        k.startsWith('break'),
      )
    expect(breaks([1, 3])).toEqual(['break:1', 'break:3'])
    // Round 5 is the last: its reveal goes straight to the podium.
    expect(breaks([5, 9])).toEqual([])
    expect(breaks([])).toEqual([])
  })

  it('numbers the breaks so each shows different photos, and keeps the next clue off phones', () => {
    let room = runAlone(startedRoom({ ...fast, breakAfter: [2, 4] }), 1000, (r) => r.phase.name === 'break').room
    expect(snapshotsFor(room, 'https://wedding.test', 0).screen.stage).toMatchObject({
      name: 'break',
      index: 2,
      nth: 0,
    })
    room = runAlone(room, 0, (r) => r.phase.name === 'break' && r.phase.index === 4).room
    expect(snapshotsFor(room, 'https://wedding.test', 0).screen.stage).toMatchObject({
      name: 'break',
      index: 4,
      nth: 1,
      slideMs: 15_000,
    })
    expect(playerSnapshot(room, room.players[0], 0).stage).toEqual({ name: 'break', index: 4 })
  })

  it('in manual mode stops at every stage, breaks included, and moves only on Next', () => {
    let room = startedRoom({ ...fast, on: false })
    room = ok(next(room, 2000))
    expect(nextAutoStep(room)).toBeNull()
    expect(runDue(room, 10 ** 9)).toBe(room)
    expect(snapshotsFor(room, 'https://wedding.test', 0).admin.autoStep).toBeNull()
    while (room.phase.name !== 'leaderboard' || room.phase.index !== 3) room = ok(next(room, 3000))
    room = ok(next(room, 3000))
    expect(room.phase.name).toBe('break')
    expect(nextAutoStep(room)).toBeNull()
    room = ok(next(room, 4000))
    expect(room.phase).toMatchObject({ name: 'question', index: 4 })
  })

  it('a manual Next moves on at once and restarts the wait; the planned automatic step is then stale', () => {
    const reveal = ok(command(startedRoom(fast, allScored), { type: 'next', from: 'question:0' }, 5000))
    const planned = nextAutoStep(reveal)
    if (planned?.kind !== 'next') throw new Error('no automatic step planned')
    const board = ok(next(reveal, 12_000))
    expect(board.phase.name).toBe('leaderboard')
    expect(nextAutoStep(board)?.at).toBe(22_000)
    // The step planned for the reveal can no longer skip the leaderboard.
    expect(command(board, planned.command, 20_000)).toEqual({ ok: false, error: 'stale' })
    expect(runDue(board, 20_000)).toBe(board)
  })

  it('pause holds the wait and resume gives back the time that was left', () => {
    const reveal = ok(command(startedRoom(fast, allScored), { type: 'next', from: 'question:0' }, 5000))
    const paused = ok(command(reveal, { type: 'pause' }, 8000))
    expect(paused.phase).toMatchObject({ wait: { kind: 'paused', remainingMs: 22_000 } })
    expect(nextAutoStep(paused)).toBeNull()
    expect(runDue(paused, 10 ** 9)).toBe(paused)
    expect(snapshotsFor(paused, 'https://wedding.test', 0).admin.autoStep).toEqual({
      kind: 'paused',
      remainingMs: 22_000,
    })
    const resumed = ok(command(paused, { type: 'resume' }, 60_000))
    expect(nextAutoStep(resumed)?.at).toBe(82_000)
    // A Next while paused still moves on, and the new stage runs by itself.
    const board = ok(next(paused, 61_000))
    expect(board.phase).toMatchObject({ name: 'leaderboard', wait: { kind: 'running', deadline: 71_000 } })
    // With auto-run off there is no clock to pause between questions.
    expect(command(startedRoom({ ...fast, on: false }), { type: 'pause' }, 2000).ok).toBe(true)
    const manualReveal = ok(next(startedRoom({ ...fast, on: false }), 2000))
    expect(command(manualReveal, { type: 'pause' }, 3000)).toEqual({ ok: false, error: 'invalid-phase' })
  })

  it('set-auto restarts a running wait with the new timing, and turning it on starts the clock from now', () => {
    const reveal = ok(command(startedRoom(fast, allScored), { type: 'next', from: 'question:0' }, 5000))
    // Question 0 is a map round, so the choice-round time leaves its wait alone.
    const choiceOnly = ok(command(reveal, { type: 'set-auto', auto: { revealSec: 4 } }, 9000))
    expect(nextAutoStep(choiceOnly)?.at).toBe(34_000)
    const shorter = ok(command(choiceOnly, { type: 'set-auto', auto: { mapRevealSec: 4 } }, 9000))
    expect(nextAutoStep(shorter)?.at).toBe(13_000)
    expect(shorter.auto).toEqual({ ...fast, revealSec: 4, mapRevealSec: 4 })
    const off = ok(command(shorter, { type: 'set-auto', auto: { on: false } }, 10_000))
    expect(nextAutoStep(off)).toBeNull()
    const on = ok(command(off, { type: 'set-auto', auto: { on: true } }, 50_000))
    expect(nextAutoStep(on)?.at).toBe(54_000)
    const tidy = ok(command(on, { type: 'set-auto', auto: { breakAfter: [7, 3, 3] } }, 50_000))
    expect(tidy.auto.breakAfter).toEqual([3, 7])
  })

  it('reset keeps the host settings', () => {
    const room = ok(command(startedRoom({ ...fast, revealSec: 9 }), { type: 'reset' }, 2000))
    expect(room.phase.name).toBe('lobby')
    expect(room.auto.revealSec).toBe(9)
  })

  it('validates set-auto at the boundary', () => {
    const parse = (auto: unknown) => AdminCommandSchema.safeParse({ type: 'set-auto', auto }).success
    expect(parse({ on: false })).toBe(true)
    expect(
      parse({
        revealSec: 1,
        mapRevealSec: 300,
        leaderboardSec: 300,
        podiumStepSec: 60,
        breakSec: 600,
        breakAfter: [3, 7],
      }),
    ).toBe(true)
    expect(parse({ revealSec: 0 })).toBe(false)
    expect(parse({ mapRevealSec: 0 })).toBe(false)
    expect(parse({ mapRevealSec: 301 })).toBe(false)
    expect(parse({ podiumStepSec: 61 })).toBe(false)
    expect(parse({ breakSec: 2.5 })).toBe(false)
    expect(parse({ breakAfter: [0] })).toBe(false)
    expect(parse({ breakAfter: '3,7' })).toBe(false)
    expect(parse({ speed: 2 })).toBe(false)
  })

  it('a save from before auto-run parses with the defaults', () => {
    const { auto: _auto, ...legacy } = startedRoom()
    const reveal = { ...legacy, phase: { name: 'reveal', index: 0 } }
    const parsed = RoomSchema.parse(JSON.parse(JSON.stringify(reveal)))
    expect(parsed.auto).toEqual(DEFAULT_AUTO)
    expect(parsed.phase).toEqual({ name: 'reveal', index: 0 })
  })

  it('a save from before map reveals had their own time gets 30 s for maps and keeps its other values', () => {
    const room = startedRoom({ ...DEFAULT_AUTO, revealSec: 30, breakAfter: [2] })
    const { mapRevealSec: _map, ...oldAuto } = room.auto
    const parsed = RoomSchema.parse(JSON.parse(JSON.stringify({ ...room, auto: oldAuto })))
    expect(parsed.auto).toEqual({ ...DEFAULT_AUTO, revealSec: 30, mapRevealSec: 30, breakAfter: [2] })
  })
})
