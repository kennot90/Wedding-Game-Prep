import { describe, expect, it } from 'vitest'
import { DEFAULT_AUTO, toPublicQuestion, type Timer } from '../../../../shared/protocol'
import { sampleQuiz } from '../../../../server/src/sampleQuiz'
import type { Stage } from './actions'
import { autoStatus, formatRounds, parseRounds, parseSeconds } from './autoRun'

const board: Stage = { name: 'leaderboard', index: 2, rows: [] }
const running: Timer = { kind: 'running', deadline: 0 }

describe('auto-run card', () => {
  it('counts down to the next step, and says what happens when nothing will move by itself', () => {
    expect(autoStatus(board, DEFAULT_AUTO, running, 11_200)).toBe('Next step in 12 s')
    expect(autoStatus(board, DEFAULT_AUTO, running, -50)).toBe('Next step in 0 s')
    expect(autoStatus(board, DEFAULT_AUTO, { kind: 'paused', remainingMs: 4000 }, 4000)).toContain('Paused')
    expect(autoStatus(board, { ...DEFAULT_AUTO, on: false }, null, 0)).toContain('Auto-run is off')
    expect(autoStatus({ name: 'lobby', names: [] }, DEFAULT_AUTO, null, 0)).toContain('Start game')
    const question: Stage = {
      name: 'question',
      index: 0,
      question: toPublicQuestion(sampleQuiz.questions[0]!),
      timer: running,
      answered: 0,
    }
    expect(autoStatus(question, DEFAULT_AUTO, null, 0)).toContain('ends by itself')
    expect(autoStatus({ name: 'podium', revealed: 5, top: [] }, DEFAULT_AUTO, null, 0)).toBe('The game is over.')
    expect(autoStatus({ name: 'podium', revealed: 3, top: [] }, DEFAULT_AUTO, null, 0)).not.toBe('The game is over.')
  })

  it('accepts whole seconds inside the limits only', () => {
    expect(parseSeconds(' 15 ', 'revealSec')).toEqual({ ok: true, value: 15 })
    expect(parseSeconds('0', 'revealSec').ok).toBe(false)
    expect(parseSeconds('2.5', 'breakSec').ok).toBe(false)
    expect(parseSeconds('61', 'podiumStepSec')).toEqual({ ok: false, error: 'Enter a whole number from 1 to 60.' })
    expect(parseSeconds('', 'leaderboardSec').ok).toBe(false)
  })

  it('reads break rounds however they are typed', () => {
    expect(parseRounds('3, 7')).toEqual({ ok: true, value: [3, 7] })
    expect(parseRounds('7 3 3')).toEqual({ ok: true, value: [3, 7] })
    expect(parseRounds('3，7')).toEqual({ ok: true, value: [3, 7] })
    expect(parseRounds('  ')).toEqual({ ok: true, value: [] })
    expect(parseRounds('3, x').ok).toBe(false)
    expect(parseRounds('0').ok).toBe(false)
    expect(formatRounds([3, 7])).toBe('3, 7')
  })
})
