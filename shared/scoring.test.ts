import { describe, expect, it } from 'vitest'
import { QuizSchema, type ChoiceQuestion, type LatLng, type MapQuestion } from './quiz'
import { sampleQuiz } from '../server/src/sampleQuiz'
import { distanceKm, mapAccuracy, scoreChoice, scoreMap } from './scoring'

// Expected values come from the brief's rule: points = maxPoints × accuracy × (0.5 + 0.5 × speed),
// map accuracy = 1 within fullRadiusKm, then exp(-(d - fullRadiusKm) / falloffKm).

const SINGAPORE: LatLng = { lat: 1.3521, lng: 103.8198 }
const PARIS: LatLng = { lat: 48.8566, lng: 2.3522 }
const LONDON: LatLng = { lat: 51.5074, lng: -0.1278 }
const NEW_YORK: LatLng = { lat: 40.7128, lng: -74.006 }
const SYDNEY: LatLng = { lat: -33.8688, lng: 151.2093 }

/** Length of one degree of arc on a sphere of radius 6371 km. */
const KM_PER_DEGREE = (Math.PI * 6371) / 180

const text = (en: string) => ({ en, zh: `${en}（中文）` })

function mapQuestion(overrides: Record<string, unknown> = {}): MapQuestion {
  const quiz = QuizSchema.parse({
    id: 'q',
    title: text('Test'),
    questions: [
      {
        id: 'map-1',
        kind: 'map',
        prompt: text('Where?'),
        timeLimitSec: 30,
        answer: { lat: 0, lng: 0 },
        answerLabel: text('Null Island'),
        view: { center: { lat: 0, lng: 0 }, zoom: 3 },
        fullRadiusKm: 2,
        falloffKm: 400,
        ...overrides,
      },
    ],
  })
  const q = quiz.questions[0]
  if (q.kind !== 'map') throw new Error('fixture should be a map question')
  return q
}

function choiceQuestion(overrides: Record<string, unknown> = {}): ChoiceQuestion {
  const quiz = QuizSchema.parse({
    id: 'q',
    title: text('Test'),
    questions: [
      {
        id: 'choice-1',
        kind: 'choice',
        prompt: text('Which?'),
        timeLimitSec: 20,
        options: [text('A'), text('B'), text('C'), text('D')],
        correctIndex: 1,
        ...overrides,
      },
    ],
  })
  const q = quiz.questions[0]
  if (q.kind !== 'choice') throw new Error('fixture should be a choice question')
  return q
}

/** A point on the equator `km` east of (0, 0). */
const eastOfNullIsland = (km: number): LatLng => ({ lat: 0, lng: km / KM_PER_DEGREE })

describe('distanceKm', () => {
  it('Singapore to Paris is about 10,700 km', () => {
    const d = distanceKm(SINGAPORE, PARIS)
    expect(d).toBeGreaterThan(10_600)
    expect(d).toBeLessThan(10_850)
  })

  it('London to New York is about 5,570 km', () => {
    const d = distanceKm(LONDON, NEW_YORK)
    expect(d).toBeGreaterThan(5_520)
    expect(d).toBeLessThan(5_620)
  })

  it('Singapore to Sydney is about 6,300 km', () => {
    const d = distanceKm(SINGAPORE, SYDNEY)
    expect(d).toBeGreaterThan(6_250)
    expect(d).toBeLessThan(6_350)
  })

  it('is zero for the same point', () => {
    expect(distanceKm(PARIS, PARIS)).toBe(0)
    expect(distanceKm(SINGAPORE, { ...SINGAPORE })).toBe(0)
  })

  it('is symmetric', () => {
    expect(distanceKm(SINGAPORE, PARIS)).toBeCloseTo(distanceKm(PARIS, SINGAPORE), 9)
  })

  it('takes the short way across the antimeridian', () => {
    const west = { lat: 0, lng: 179.5 }
    const east = { lat: 0, lng: -179.5 }
    expect(distanceKm(west, east)).toBeCloseTo(KM_PER_DEGREE, 3)
    expect(distanceKm(east, west)).toBeCloseTo(KM_PER_DEGREE, 3)
  })

  it('treats longitude 180 and -180 as the same meridian', () => {
    expect(distanceKm({ lat: 10, lng: 180 }, { lat: 10, lng: -180 })).toBeCloseTo(0, 6)
  })

  it('is half the circumference (about 20,015 km) between antipodes, never NaN', () => {
    const antipodes: Array<[LatLng, LatLng]> = [
      [
        { lat: 0, lng: 0 },
        { lat: 0, lng: 180 },
      ],
      [
        { lat: 90, lng: 0 },
        { lat: -90, lng: 0 },
      ],
      [SINGAPORE, { lat: -SINGAPORE.lat, lng: SINGAPORE.lng - 180 }],
      [PARIS, { lat: -PARIS.lat, lng: PARIS.lng - 180 }],
    ]
    for (const [a, b] of antipodes) {
      const d = distanceKm(a, b)
      expect(Number.isFinite(d)).toBe(true)
      expect(d).toBeCloseTo(Math.PI * 6371, 0)
    }
  })
})

describe('mapAccuracy', () => {
  const q = mapQuestion({ fullRadiusKm: 2, falloffKm: 400 })

  it('is 1 anywhere inside fullRadiusKm, including the edge', () => {
    expect(mapAccuracy(q, 0)).toBe(1)
    expect(mapAccuracy(q, 1.5)).toBe(1)
    expect(mapAccuracy(q, 2)).toBe(1)
  })

  it('drops below 1 just outside fullRadiusKm', () => {
    expect(mapAccuracy(q, 2.001)).toBeLessThan(1)
    expect(mapAccuracy(q, 2.001)).toBeGreaterThan(0.99)
  })

  it('decays by a factor of e every falloffKm beyond the radius', () => {
    expect(mapAccuracy(q, 2 + 400)).toBeCloseTo(Math.exp(-1), 12)
    expect(mapAccuracy(q, 2 + 800)).toBeCloseTo(Math.exp(-2), 12)
    expect(mapAccuracy(q, 2 + 200)).toBeCloseTo(Math.exp(-0.5), 12)
  })

  it('keeps decreasing with distance and stays positive', () => {
    const far = mapAccuracy(q, 20_000)
    expect(far).toBeGreaterThanOrEqual(0)
    expect(far).toBeLessThan(mapAccuracy(q, 10_000))
  })

  it('with fullRadiusKm 0 only an exact hit is perfect', () => {
    const strict = mapQuestion({ fullRadiusKm: 0, falloffKm: 10 })
    expect(mapAccuracy(strict, 0)).toBe(1)
    expect(mapAccuracy(strict, 10)).toBeCloseTo(Math.exp(-1), 12)
  })
})

describe('scoreMap', () => {
  const q = mapQuestion({ timeLimitSec: 30, fullRadiusKm: 2, falloffKm: 400 })
  const limitMs = 30_000

  it('no pin scores 0 points and has no distance', () => {
    expect(scoreMap(q, null, 1_000)).toEqual({
      kind: 'map',
      guess: null,
      distanceKm: null,
      points: 0,
      answerMs: 30_000,
    })
    expect(scoreMap(q, null, 0).points).toBe(0)
  })

  it('a perfect pin answered instantly earns maxPoints', () => {
    const r = scoreMap(q, { lat: 0, lng: 0 }, 0)
    expect(r).toEqual({ kind: 'map', guess: { lat: 0, lng: 0 }, distanceKm: 0, points: 1000, answerMs: 0 })
  })

  it('a perfect pin at the deadline earns 50% of maxPoints', () => {
    expect(scoreMap(q, { lat: 0, lng: 0 }, limitMs).points).toBe(500)
  })

  it('a perfect pin at half time earns 75% of maxPoints', () => {
    expect(scoreMap(q, { lat: 0, lng: 0 }, limitMs / 2).points).toBe(750)
  })

  it('overtime is clamped to the deadline score, never lower', () => {
    expect(scoreMap(q, { lat: 0, lng: 0 }, limitMs + 1).points).toBe(500)
    expect(scoreMap(q, { lat: 0, lng: 0 }, limitMs * 10).points).toBe(500)
  })

  it('negative elapsed time (clock skew) is clamped to an instant answer, never above maxPoints', () => {
    expect(scoreMap(q, { lat: 0, lng: 0 }, -5_000).points).toBe(1000)
  })

  it('any pin inside fullRadiusKm is a perfect pin', () => {
    const r = scoreMap(q, eastOfNullIsland(1.5), 0)
    expect(r.kind === 'map' && r.distanceKm).toBeCloseTo(1.5, 3)
    expect(r.points).toBe(1000)
  })

  it('a pin one falloff beyond the radius earns maxPoints / e', () => {
    const guess = eastOfNullIsland(2 + 400)
    expect(scoreMap(q, guess, 0).points).toBe(Math.round(1000 * Math.exp(-1))) // 368
    expect(scoreMap(q, guess, limitMs).points).toBe(Math.round(1000 * Math.exp(-1) * 0.5)) // 184
  })

  it('speed only multiplies accuracy: a hopeless pin earns ~0 however fast', () => {
    const antipode = { lat: 0, lng: 180 }
    expect(scoreMap(q, antipode, 0).points).toBe(0)
    expect(scoreMap(q, antipode, limitMs).points).toBe(0)
  })

  it('returns whole points', () => {
    for (const km of [0.5, 3, 77, 401, 1234]) {
      for (const ms of [0, 1234, 17_777, 30_000]) {
        expect(Number.isInteger(scoreMap(q, eastOfNullIsland(km), ms).points)).toBe(true)
      }
    }
  })

  it('honours maxPoints 2000 (double points round)', () => {
    const double = mapQuestion({ maxPoints: 2000 })
    expect(double.maxPoints).toBe(2000)
    expect(scoreMap(double, { lat: 0, lng: 0 }, 0).points).toBe(2000)
    expect(scoreMap(double, { lat: 0, lng: 0 }, limitMs).points).toBe(1000)
    expect(scoreMap(double, null, 0).points).toBe(0)
  })

  it('scores the sample Paris question from Singapore near zero', () => {
    const paris = sampleQuiz.questions.find((x) => x.id === 'dream-trip')
    if (paris?.kind !== 'map') throw new Error('sample quiz should have the dream-trip map question')
    const r = scoreMap(paris, SINGAPORE, 0)
    expect(r.points).toBe(0)
    expect(r.kind === 'map' && r.distanceKm).toBeGreaterThan(10_600)
  })
})

describe('scoreChoice', () => {
  const q = choiceQuestion({ timeLimitSec: 20, correctIndex: 1 })
  const limitMs = 20_000

  it('correct and instant earns maxPoints', () => {
    expect(scoreChoice(q, 1, 0)).toEqual({ kind: 'choice', choice: 1, correct: true, points: 1000, answerMs: 0 })
  })

  it('correct at half time earns 75%', () => {
    expect(scoreChoice(q, 1, limitMs / 2).points).toBe(750)
  })

  it('correct at the deadline or later earns 50%', () => {
    expect(scoreChoice(q, 1, limitMs).points).toBe(500)
    expect(scoreChoice(q, 1, limitMs * 3).points).toBe(500)
  })

  it('wrong earns 0 however fast', () => {
    expect(scoreChoice(q, 0, 0)).toEqual({ kind: 'choice', choice: 0, correct: false, points: 0, answerMs: 0 })
    expect(scoreChoice(q, 3, limitMs).points).toBe(0)
  })

  it('no answer earns 0 and is not correct', () => {
    expect(scoreChoice(q, null, 0)).toEqual({
      kind: 'choice',
      choice: null,
      correct: false,
      points: 0,
      answerMs: 20_000,
    })
  })

  it('an index that is not an option is wrong', () => {
    expect(scoreChoice(q, 7, 0)).toEqual({ kind: 'choice', choice: 7, correct: false, points: 0, answerMs: 0 })
    expect(scoreChoice(q, -1, 0)).toEqual({ kind: 'choice', choice: -1, correct: false, points: 0, answerMs: 0 })
  })

  it('negative elapsed time is clamped, never above maxPoints', () => {
    expect(scoreChoice(q, 1, -10_000).points).toBe(1000)
  })

  it('honours maxPoints 2000 on the sample finale', () => {
    const finale = sampleQuiz.questions.find((x) => x.id === 'finale')
    if (finale?.kind !== 'choice') throw new Error('sample quiz should have the finale choice question')
    expect(scoreChoice(finale, finale.correctIndex, 0).points).toBe(2000)
    expect(scoreChoice(finale, finale.correctIndex, finale.timeLimitSec * 1000).points).toBe(1000)
    expect(scoreChoice(finale, (finale.correctIndex + 1) % finale.options.length, 0).points).toBe(0)
  })
})

describe('answerMs for the tie-break', () => {
  const q = mapQuestion({ timeLimitSec: 30 })
  it('records the clamped answer time', () => {
    expect(scoreMap(q, q.answer, 12_345).answerMs).toBe(12_345)
    expect(scoreMap(q, q.answer, 99_000).answerMs).toBe(30_000)
    expect(scoreMap(q, q.answer, -50).answerMs).toBe(0)
  })
})
