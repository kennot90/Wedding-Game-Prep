import { describe, expect, it } from 'vitest'
import { PRIZE_PLACES, type Answer, type LeaderRow, type PlayerId } from '../../../shared/protocol'
import {
  initialRound,
  isLocked,
  myPrize,
  podiumPlaces,
  resultTone,
  revealedOption,
  revealSummary,
  roundReducer,
  submitOutcome,
  showMyFinalRank,
  shownAnswer,
  type RoundEvent,
  type RoundLocal,
} from './round'

const a: Answer = { kind: 'map', guess: { lat: 1, lng: 2 } }
const b: Answer = { kind: 'map', guess: { lat: 3, lng: 4 } }

function run(events: RoundEvent[], from: RoundLocal = initialRound(null)): RoundLocal {
  return events.reduce(roundReducer, from)
}

describe('round local state', () => {
  it('a refresh restores the draft from the snapshot', () => {
    const s = initialRound({ answer: a, locked: false })
    expect(shownAnswer(s)).toEqual(a)
    expect(isLocked(s)).toBe(false)
  })

  it('a refresh after Confirm restores the lock', () => {
    const s = initialRound({ answer: a, locked: true })
    expect(isLocked(s)).toBe(true)
    expect(roundReducer(s, { type: 'draft', answer: b })).toBe(s)
  })

  it('an echo of an older draft does not move the pin back', () => {
    const s = run([
      { type: 'draft', answer: a },
      { type: 'draft', answer: b },
      { type: 'snapshot', mine: { answer: a, locked: false } },
    ])
    expect(shownAnswer(s)).toEqual(b)
  })

  it('a lock carries its answer, so a tap locks the option tapped even before a re-render', () => {
    const tap: Answer = { kind: 'choice', choice: 2 }
    const s = run([{ type: 'lock', answer: tap }])
    expect(s.submit).toEqual({ kind: 'sending', attempt: 1 })
    expect(shownAnswer(s)).toEqual(tap)
  })

  it('a double tap sends one attempt and keeps the first pick', () => {
    const first: Answer = { kind: 'choice', choice: 0 }
    const s = run([
      { type: 'lock', answer: first },
      { type: 'lock', answer: { kind: 'choice', choice: 3 } },
    ])
    expect(s.submit).toEqual({ kind: 'sending', attempt: 1 })
    expect(shownAnswer(s)).toEqual(first)
  })

  it('locks at once and stays locked through the ack and the snapshot', () => {
    let s = run([{ type: 'lock', answer: a }])
    expect(isLocked(s)).toBe(true)
    // A snapshot sent before the server handled the submit still says unlocked.
    s = roundReducer(s, { type: 'snapshot', mine: { answer: a, locked: false } })
    expect(isLocked(s)).toBe(true)
    s = roundReducer(s, { type: 'submit-ack', attempt: 1, outcome: 'ok' })
    s = roundReducer(s, { type: 'snapshot', mine: { answer: a, locked: true } })
    expect(isLocked(s)).toBe(true)
  })

  it('a rejected submit unlocks so the guest can try again', () => {
    const s = run([
      { type: 'lock', answer: a },
      { type: 'submit-ack', attempt: 1, outcome: 'rejected' },
    ])
    expect(isLocked(s)).toBe(false)
    expect(shownAnswer(s)).toEqual(a)
  })

  it('an unreachable server (offline tap or ack timeout) holds the pick, then retries until the ack', () => {
    let s = run([
      { type: 'lock', answer: a },
      { type: 'submit-ack', attempt: 1, outcome: 'retry' },
    ])
    expect(s.submit).toEqual({ kind: 'held', attempt: 1 })
    expect(isLocked(s)).toBe(true)
    expect(shownAnswer(s)).toEqual(a)
    s = roundReducer(s, { type: 'retry' })
    expect(s.submit).toEqual({ kind: 'sending', attempt: 2 })
    // The first attempt's ack arriving late is ignored; only the current attempt counts.
    expect(roundReducer(s, { type: 'submit-ack', attempt: 1, outcome: 'rejected' })).toBe(s)
    s = roundReducer(s, { type: 'submit-ack', attempt: 2, outcome: 'ok' })
    expect(s.submit).toEqual({ kind: 'sent' })
  })

  it('a held pick the server already locked stops retrying', () => {
    const s = run([
      { type: 'lock', answer: a },
      { type: 'submit-ack', attempt: 1, outcome: 'retry' },
      { type: 'snapshot', mine: { answer: a, locked: true } },
    ])
    expect(s.submit).toEqual({ kind: 'sent' })
    expect(roundReducer(s, { type: 'retry' })).toBe(s)
  })

  it('the host redoing the question clears the pin and the lock', () => {
    let s = run([
      { type: 'lock', answer: a },
      { type: 'submit-ack', attempt: 1, outcome: 'ok' },
      { type: 'snapshot', mine: { answer: a, locked: true } },
    ])
    s = roundReducer(s, { type: 'snapshot', mine: null })
    expect(isLocked(s)).toBe(false)
    expect(shownAnswer(s)).toBeNull()
  })

  it('a redo while a pick is held drops it, so the old pick is not sent into the new round', () => {
    let s = run([
      { type: 'snapshot', mine: { answer: a, locked: false } },
      { type: 'lock', answer: a },
      { type: 'submit-ack', attempt: 1, outcome: 'retry' },
    ])
    s = roundReducer(s, { type: 'snapshot', mine: null })
    expect(s.submit).toEqual({ kind: 'idle' })
    expect(shownAnswer(s)).toBeNull()
    // A late ack from before the redo cannot lock the new round either.
    expect(roundReducer(s, { type: 'submit-ack', attempt: 1, outcome: 'ok' })).toBe(s)
  })

  it('a later snapshot that is still unlocked after an ok ack unlocks (server disagreed)', () => {
    const s = run([
      { type: 'lock', answer: a },
      { type: 'submit-ack', attempt: 1, outcome: 'ok' },
      { type: 'snapshot', mine: { answer: a, locked: false } },
    ])
    expect(isLocked(s)).toBe(false)
  })

  it('once locked the server answer is shown', () => {
    const s = run([
      { type: 'draft', answer: b },
      { type: 'snapshot', mine: { answer: a, locked: true } },
    ])
    expect(shownAnswer(s)).toEqual(a)
  })
})

describe('submit ack', () => {
  it('keeps the pick and retries when the server could not take it yet', () => {
    expect(submitOutcome(true, undefined)).toBe('retry')
    expect(submitOutcome(false, { ok: false, error: 'not-joined' })).toBe('retry')
    expect(submitOutcome(false, { ok: false, error: 'paused' })).toBe('retry')
  })

  it('counts an answer the server already locked (an earlier lost ack) as done', () => {
    expect(submitOutcome(false, { ok: true })).toBe('ok')
    expect(submitOutcome(false, { ok: false, error: 'locked' })).toBe('ok')
  })

  it('lets the guest pick again when the server refuses for good', () => {
    expect(submitOutcome(false, { ok: false, error: 'too-late' })).toBe('rejected')
    expect(submitOutcome(false, { ok: false, error: 'invalid-answer' })).toBe('rejected')
  })
})

describe('reveal', () => {
  const pin = { lat: 0, lng: 0 }
  it('no pin, no tap and no result all read as skipped', () => {
    expect(revealSummary(null)).toEqual({ kind: 'skipped' })
    expect(revealSummary({ kind: 'map', guess: null, distanceKm: null, points: 0, answerMs: 1 })).toEqual({
      kind: 'skipped',
    })
    expect(revealSummary({ kind: 'choice', choice: null, correct: false, points: 0, answerMs: 1 })).toEqual({
      kind: 'skipped',
    })
  })

  it('only a scoring answer gets the green tone; a skip is called out on its own', () => {
    const tone = (r: Parameters<typeof revealSummary>[0]) => resultTone(revealSummary(r))
    expect(tone({ kind: 'map', guess: pin, distanceKm: 2, points: 700, answerMs: 1 })).toBe('good')
    expect(tone({ kind: 'map', guess: pin, distanceKm: 9000, points: 0, answerMs: 1 })).toBe('none')
    expect(tone({ kind: 'choice', choice: 1, correct: true, points: 900, answerMs: 1 })).toBe('good')
    expect(tone({ kind: 'choice', choice: 2, correct: false, points: 0, answerMs: 1 })).toBe('none')
    expect(tone(null)).toBe('skipped')
  })

  it('tags the answer and the guest’s own pick separately', () => {
    const marks = (choice: number | null) => [0, 1, 2, 3].map((i) => revealedOption(i, 1, choice))
    // Skipped: the answer is tagged, nothing is marked as theirs.
    expect(marks(null)).toEqual(['other', 'answer', 'other', 'other'])
    expect(marks(1)).toEqual(['other', 'picked-right', 'other', 'other'])
    expect(marks(3)).toEqual(['other', 'answer', 'other', 'picked-wrong'])
  })
})

describe('podium', () => {
  const row = (rank: number): LeaderRow => ({
    rank,
    playerId: `p${rank}` as PlayerId,
    name: `P${rank}`,
    score: 100 - rank,
    prevRank: null,
    gained: 0,
  })
  const top = [1, 2, 3, 4, 5].map(row)
  const shown = (rows: LeaderRow[], n: number) =>
    podiumPlaces(rows, n).map((p) => (p.kind === 'won' ? p.row.name : p.kind))

  it('reveals one place at a time from 5th up to 1st', () => {
    expect(PRIZE_PLACES).toBe(5)
    expect(shown(top, 0)).toEqual(['coming', 'coming', 'coming', 'coming', 'coming'])
    expect(shown(top, 1)).toEqual(['coming', 'coming', 'coming', 'coming', 'P5'])
    expect(shown(top, 2)).toEqual(['coming', 'coming', 'coming', 'P4', 'P5'])
    expect(shown(top, 3)).toEqual(['coming', 'coming', 'P3', 'P4', 'P5'])
    expect(shown(top, 4)).toEqual(['coming', 'P2', 'P3', 'P4', 'P5'])
    expect(shown(top, 5)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5'])
  })

  it('never names a place before its turn, even when the rows are there', () => {
    // The big screen holds every prize row; the reveal count alone decides what shows.
    for (let n = 0; n <= PRIZE_PLACES; n++)
      for (const place of podiumPlaces(top, n)) expect(place.kind === 'won').toBe(place.rank > PRIZE_PLACES - n)
  })

  it('with three guests, 5th and 4th are revealed as empty places', () => {
    const three = top.slice(0, 3)
    expect(shown(three, 1)).toEqual(['coming', 'coming', 'coming', 'coming', 'empty'])
    expect(shown(three, 5)).toEqual(['P1', 'P2', 'P3', 'empty', 'empty'])
  })

  it('celebrates my prize only once my place is out, 4th and 5th included', () => {
    const me = 'p4' as PlayerId
    // What the phone holds at each step: only revealed rows, as the server sends them.
    const phoneTop = (n: number) => top.filter((r) => r.rank > PRIZE_PLACES - n)
    expect(myPrize(podiumPlaces(phoneTop(1), 1), me)).toBeNull()
    expect(myPrize(podiumPlaces(phoneTop(2), 2), me)).toBe(4)
    expect(myPrize(podiumPlaces(phoneTop(5), 5), me)).toBe(4)
    expect(myPrize(podiumPlaces(phoneTop(5), 5), 'p6' as PlayerId)).toBeNull()
  })

  it('holds my final rank back until every place is out', () => {
    for (const rank of [1, 4, 5, 6, 12]) {
      for (let n = 0; n < PRIZE_PLACES; n++) expect(showMyFinalRank(rank, n)).toBe(false)
      expect(showMyFinalRank(rank, PRIZE_PLACES)).toBe(true)
    }
    expect(showMyFinalRank(null, PRIZE_PLACES)).toBe(false)
  })
})

describe('optionTextSize', () => {
  it('keeps short options big and shrinks long ones, counting a Chinese character as two letters', async () => {
    const { optionTextSize } = await import('./ChoiceRound')
    expect(optionTextSize(['Alex', 'Sam'])).toBe('normal')
    expect(optionTextSize(['Twice a year', "Sam doesn't plan at all and wings it"])).toBe('longer')
    expect(optionTextSize(['Both of us together', 'Alex'])).toBe('long')
    expect(optionTextSize(['当他每天早上都为她冲咖啡的时候'])).toBe('long')
  })

  it('steps down just past 16 and 30 letters wide, judged by the widest option', async () => {
    const { optionTextSize } = await import('./ChoiceRound')
    expect(optionTextSize(['a'.repeat(16)])).toBe('normal')
    expect(optionTextSize(['a'.repeat(17)])).toBe('long')
    expect(optionTextSize(['a'.repeat(30)])).toBe('long')
    expect(optionTextSize(['6', '8', 'a'.repeat(31)])).toBe('longer')
    expect(optionTextSize(['一二三四五六七八'])).toBe('normal')
    expect(optionTextSize(['一二三四五六七八九'])).toBe('long')
    expect(optionTextSize([])).toBe('normal')
  })
})
