import { describe, expect, it } from 'vitest'
import {
  DEFAULT_AUTO,
  PlayerIdSchema,
  toPublicQuestion,
  type AdminPlayerRow,
  type Timer,
} from '../../../../shared/protocol'
import { sampleQuiz } from '../../../../server/src/sampleQuiz'
import {
  commandErrorText,
  filterRoster,
  movesStage,
  phaseOf,
  primaryAction,
  questionMark,
  roundStat,
  roundText,
  screenSwitch,
  secondaryActions,
  sortRoster,
  buttonLockKey,
  timerAction,
  tooLateToEnd,
  type Stage,
} from './actions'

const mapQ = sampleQuiz.questions[0]!
const total = 5
const rounds = { practice: 0, scored: total }
const withPractice = { practice: 2, scored: 5 }
const running: Timer = { kind: 'running', deadline: 1_000 }
const paused: Timer = { kind: 'paused', remainingMs: 12_000 }

const lobby: Stage = { name: 'lobby', names: [] }
const question = (timer: Timer, answered = 40, index = 0): Stage => ({
  name: 'question',
  index,
  question: toPublicQuestion(mapQ),
  timer,
  answered,
})
const reveal: Stage = { name: 'reveal', index: 2, question: mapQ, pins: [], choiceCounts: [], answered: 50 }
const board = (index: number): Stage => ({ name: 'leaderboard', index, rows: [] })
const podium = (revealed: number): Stage => ({ name: 'podium', revealed, top: [] })

const auto = { ...DEFAULT_AUTO, breakAfter: [] }
const photoBreak = (index: number): Stage => ({ name: 'break', index, nth: 0, since: 0, slideMs: 15_000 })
const primary = (stage: Stage, players = 60, connected = 58) =>
  primaryAction({ stage, rounds, players, connected, auto })

describe('primary action', () => {
  it('lobby starts the game, and asks first only when nobody has joined', () => {
    const a = primary(lobby)
    expect(a).toMatchObject({ kind: 'command', command: { type: 'start' }, label: 'Start game', confirm: null })
    expect(primary(lobby, 0, 0)).toMatchObject({ command: { type: 'start' }, confirm: { ok: 'Start anyway' } })
  })

  it('a live question ends early with next, confirming while online guests are still answering', () => {
    const a = primary(question(running, 40), 60, 58)
    expect(a).toMatchObject({ kind: 'command', command: { type: 'next' }, label: 'End question now' })
    expect(a.kind === 'command' && a.confirm?.body).toContain('18 online guests')
    expect(primary(question(running, 58), 60, 58)).toMatchObject({ confirm: null })
    // More answers than online guests (some answered then dropped) never asks.
    expect(primary(question(running, 60), 60, 50)).toMatchObject({ confirm: null })
  })

  it('a paused question still ends with next, with a paused hint', () => {
    expect(primary(question(paused))).toMatchObject({
      command: { type: 'next' },
      label: 'End question now',
      hint: expect.stringContaining('paused'),
    })
  })

  it('reveal shows the leaderboard, or the podium after the last question', () => {
    expect(primary(reveal)).toMatchObject({ command: { type: 'next' }, label: 'Show leaderboard', confirm: null })
    expect(primary({ ...reveal, index: total - 1 })).toMatchObject({ label: 'Final podium' })
  })

  it('leaderboard goes to the next question, or the podium after the last one', () => {
    expect(primary(board(0))).toMatchObject({ command: { type: 'next' }, label: 'Next question' })
    expect(primary(board(total - 2))).toMatchObject({ label: 'Next question' })
    expect(primary(board(total - 1))).toMatchObject({ command: { type: 'next' }, label: 'Final podium' })
  })

  it('podium reveals 5th, 4th, 3rd, 2nd, then 1st, then has nothing left to do', () => {
    expect(primary(podium(0))).toMatchObject({
      command: { type: 'next', from: 'podium:0' },
      label: 'Reveal 5th place',
      hint: expect.stringContaining('0 of 5 places revealed'),
    })
    expect(primary(podium(1))).toMatchObject({ label: 'Reveal 4th place', command: { from: 'podium:1' } })
    expect(primary(podium(2))).toMatchObject({ label: 'Reveal 3rd place' })
    expect(primary(podium(3))).toMatchObject({ label: 'Reveal 2nd place' })
    expect(primary(podium(4))).toMatchObject({
      label: 'Reveal 1st place',
      hint: expect.stringContaining('4 of 5 places revealed'),
    })
    expect(primary(podium(5))).toMatchObject({ kind: 'none' })
  })
})

describe('timer and secondary actions', () => {
  it('pause while running, resume while paused, nothing outside a question', () => {
    expect(timerAction(question(running), null)?.command).toEqual({ type: 'pause' })
    expect(timerAction(question(paused), null)?.command).toEqual({ type: 'resume' })
    for (const stage of [lobby, reveal, board(1), podium(0)]) expect(timerAction(stage, null)).toBeNull()
  })

  it('between questions, pauses and resumes the auto-run wait', () => {
    for (const stage of [reveal, board(1), photoBreak(2), podium(0)]) {
      expect(timerAction(stage, running)).toMatchObject({ command: { type: 'pause' }, label: 'Pause' })
      expect(timerAction(stage, paused)).toMatchObject({ command: { type: 'resume' }, label: 'Resume' })
    }
    expect(phaseOf(board(1), paused)).toEqual({ label: 'Paused', tone: 'paused' })
    expect(buttonLockKey(board(1), running)).not.toBe(buttonLockKey(board(1), paused))
  })

  it('a photo break is announced on the leaderboard before it and skipped to the next question', () => {
    const status = { rounds: withPractice, players: 1, connected: 1, auto: { ...DEFAULT_AUTO, breakAfter: [1, 5] } }
    // Index 2 is scored round 1; round 5 is the last, so no break follows it.
    expect(primaryAction({ ...status, stage: board(2) })).toMatchObject({ label: 'Start photo break' })
    expect(primaryAction({ ...status, stage: board(1) })).toMatchObject({ label: 'Next question' })
    expect(primaryAction({ ...status, stage: board(6) })).toMatchObject({ label: 'Final podium' })
    expect(primaryAction({ ...status, stage: photoBreak(2) })).toMatchObject({
      command: { type: 'next', from: 'break:2' },
      label: 'Next question',
    })
    expect(phaseOf(photoBreak(2), running)).toEqual({ label: 'Photo break', tone: 'break' })
    expect(questionMark(3, photoBreak(2))).toBe('next')
    expect(secondaryActions(photoBreak(2), withPractice).map((a) => a.command.type)).toEqual(['end', 'reset'])
    expect(movesStage({ type: 'set-auto', auto: { on: false } })).toBe(false)
  })

  it('offers only the destructive actions that make sense, and each one asks first', () => {
    const types = (stage: Stage, r = rounds) => secondaryActions(stage, r).map((a) => a.command.type)
    expect(types(lobby)).toEqual(['reset'])
    expect(types(question(running))).toEqual(['redo', 'end', 'reset'])
    expect(types(reveal)).toEqual(['redo', 'end', 'reset'])
    expect(types(board(1))).toEqual(['end', 'reset'])
    expect(types(podium(5))).toEqual(['reset'])
    // The server refuses to end during practice, so the host is not offered it.
    expect(types(question(running, 40, 1), withPractice)).toEqual(['redo', 'reset'])
    expect(types(board(1), withPractice)).toEqual(['reset'])
    expect(types(board(2), withPractice)).toEqual(['end', 'reset'])
    for (const stage of [question(running), reveal, board(1), podium(0)]) {
      for (const a of secondaryActions(stage, rounds)) expect(a.confirm?.danger).toBe(true)
    }
  })
})

describe('status labels', () => {
  it('names the phase, with paused as its own state', () => {
    expect(phaseOf(question(running), null).tone).toBe('live')
    expect(phaseOf(question(paused), null)).toEqual({ label: 'Paused', tone: 'paused' })
    expect(phaseOf(podium(1), null).tone).toBe('podium')
  })

  it('counts rounds from 1', () => {
    const value = (stage: Stage) => roundStat(stage, rounds).value
    expect(value(lobby)).toBe('Not yet')
    expect(value(question(running, 0, 2))).toBe('3 / 5')
    expect(value(board(4))).toBe('5 / 5')
    expect(value(podium(0))).toBe('Finished')
  })

  it('numbers practice rounds on their own, then scored rounds from 1', () => {
    expect(roundStat(question(running, 0, 0), withPractice)).toEqual({ label: 'Practice', value: '1 / 2' })
    expect(roundStat(board(1), withPractice)).toEqual({ label: 'Practice', value: '2 / 2' })
    expect(roundStat(question(running, 0, 2), withPractice)).toEqual({ label: 'Round', value: '1 / 5' })
    expect(roundText(1, withPractice)).toBe('Practice 2 of 2')
    expect(roundText(6, withPractice)).toBe('Q5')
  })

  it('counts practice rounds when deciding the last question, and says when practice is over', () => {
    const last = primaryAction({ stage: board(6), rounds: withPractice, players: 1, connected: 1, auto })
    expect(last).toMatchObject({ label: 'Final podium' })
    const afterPractice = primaryAction({ stage: board(1), rounds: withPractice, players: 1, connected: 1, auto })
    expect(afterPractice).toMatchObject({ label: 'Next question', hint: expect.stringContaining('Practice is over') })
  })
})

describe('button lock key (double-tap guard)', () => {
  it('changes whenever next would do something different', () => {
    const keys = [lobby, question(running), question(paused), reveal, board(2), podium(0), podium(1)].map((stage) =>
      buttonLockKey(stage, null),
    )
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('stays the same across snapshots within one phase', () => {
    expect(buttonLockKey(question(running, 10), null)).toBe(buttonLockKey(question(running, 30), null))
  })
})

describe('run order', () => {
  it('marks done, now and next around the current question', () => {
    const marks = (stage: Stage) => [0, 1, 2, 3, 4].map((i) => questionMark(i, stage))
    expect(marks(lobby)).toEqual(['next', 'later', 'later', 'later', 'later'])
    expect(marks(reveal)).toEqual(['done', 'done', 'now', 'next', 'later'])
    expect(marks(board(2))).toEqual(['done', 'done', 'done', 'next', 'later'])
    expect(marks(podium(0))).toEqual(['done', 'done', 'done', 'done', 'done'])
  })
})

describe('roster', () => {
  const row = (name: string, score: number, rank: number): AdminPlayerRow => ({
    rank,
    id: PlayerIdSchema.parse(name),
    name,
    lang: 'en',
    connected: true,
    score,
    answeredCurrent: false,
  })
  // 小明 and Ben tie on points; the server ranked 小明 first (faster answers), as the big screen does.
  const rows = [row('Ben', 100, 4), row('Auntie Mei', 300, 1), row('小明', 100, 3), row('Priya', 200, 2)]

  it("follows the server's ranking, so ties match the big screen", () => {
    expect(sortRoster(rows).map((r) => r.name)).toEqual(['Auntie Mei', 'Priya', '小明', 'Ben'])
    expect(rows[0]!.name).toBe('Ben')
  })

  it('filters by name, ignoring case and spaces', () => {
    expect(filterRoster(rows, '  aunt ').map((r) => r.name)).toEqual(['Auntie Mei'])
    expect(filterRoster(rows, '小')).toHaveLength(1)
    expect(filterRoster(rows, '')).toHaveLength(4)
  })
})

describe('time-up guard', () => {
  const at = (deadline: number): Stage => question({ kind: 'running', deadline })

  it('blocks End question in the last moment, when the server is about to reveal by itself', () => {
    expect(tooLateToEnd(at(10_000), 0, 5_000)).toBe(false)
    expect(tooLateToEnd(at(10_000), 0, 9_000)).toBe(true)
    expect(tooLateToEnd(at(10_000), 0, 12_000)).toBe(true)
  })

  it('uses server time, and never blocks a paused question or other phases', () => {
    expect(tooLateToEnd(at(10_000), 4_000, 5_000)).toBe(true)
    expect(tooLateToEnd(question(paused), 0, 99_999)).toBe(false)
    expect(tooLateToEnd(reveal, 0, 99_999)).toBe(false)
  })
})

describe('command errors', () => {
  it('turns server codes into words and passes unknown text through', () => {
    expect(commandErrorText('invalid-phase')).toBe('the game had already moved on')
    expect(commandErrorText('stale')).toBe('the game had already moved on')
    expect(commandErrorText('in-practice')).toContain('Reset to lobby')
    expect(commandErrorText('no reply from the server')).toBe('no reply from the server')
  })
})

describe('big screen switch', () => {
  it('switches in the lobby and after the whole podium, and is locked on the game in between', () => {
    expect(screenSwitch(lobby, 'welcome')).toMatchObject({
      kind: 'switchable',
      current: 'welcome',
      gameLabel: 'Game lobby',
    })
    expect(screenSwitch(lobby, 'game')).toMatchObject({ kind: 'switchable', current: 'game' })
    expect(screenSwitch(podium(5), 'game')).toMatchObject({ kind: 'switchable', gameLabel: 'Podium' })
    for (const stage of [question(running), reveal, board(1), podium(3), podium(4)])
      expect(screenSwitch(stage, 'game').kind).toBe('locked')
  })

  it('unlocks the buttons on the ack for commands that leave the stage as it is', () => {
    expect(movesStage({ type: 'show-welcome' })).toBe(false)
    expect(movesStage({ type: 'show-game' })).toBe(false)
    expect(movesStage({ type: 'start' })).toBe(true)
  })
})
