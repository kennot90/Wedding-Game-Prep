import type { ChoiceQuestion, LatLng, MapQuestion } from './quiz'

// Every round uses the same rule: points = maxPoints × accuracy × (50% + 50% × speed).
// Speed matters as much as being right: map rounds give full accuracy anywhere in the
// right area (fullRadiusKm), so among guests who find the area, the quickest wins.
// Map rounds earn partial accuracy by distance. Choice rounds are right (1) or wrong (0).
// Speed only multiplies accuracy, so a fast wild guess earns nothing extra.
const ACCURACY_SHARE = 0.5
const SPEED_SHARE = 0.5

/** `answerMs` feeds the tie-break (lower total wins). No answer counts as the full time limit. */
export type RoundResult =
  | { kind: 'map'; guess: LatLng | null; distanceKm: number | null; points: number; answerMs: number }
  | { kind: 'choice'; choice: number | null; correct: boolean; points: number; answerMs: number }

const EARTH_RADIUS_KM = 6371

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))
}

function clampElapsed(elapsedMs: number, timeLimitSec: number): number {
  return Math.min(Math.max(elapsedMs, 0), timeLimitSec * 1000)
}

function speedFactor(elapsedMs: number, timeLimitSec: number): number {
  return 1 - clampElapsed(elapsedMs, timeLimitSec) / (timeLimitSec * 1000)
}

function points(maxPoints: number, accuracy: number, speed: number): number {
  return Math.round(maxPoints * accuracy * (ACCURACY_SHARE + SPEED_SHARE * speed))
}

export function mapAccuracy(question: MapQuestion, km: number): number {
  return km <= question.fullRadiusKm ? 1 : Math.exp(-(km - question.fullRadiusKm) / question.falloffKm)
}

export function scoreMap(question: MapQuestion, guess: LatLng | null, elapsedMs: number): RoundResult {
  const fullTime = question.timeLimitSec * 1000
  if (!guess) return { kind: 'map', guess: null, distanceKm: null, points: 0, answerMs: fullTime }
  const km = distanceKm(guess, question.answer)
  const pts = points(question.maxPoints, mapAccuracy(question, km), speedFactor(elapsedMs, question.timeLimitSec))
  return { kind: 'map', guess, distanceKm: km, points: pts, answerMs: clampElapsed(elapsedMs, question.timeLimitSec) }
}

export function scoreChoice(question: ChoiceQuestion, choice: number | null, elapsedMs: number): RoundResult {
  const correct = choice === question.correctIndex
  const pts = correct ? points(question.maxPoints, 1, speedFactor(elapsedMs, question.timeLimitSec)) : 0
  const answerMs = choice === null ? question.timeLimitSec * 1000 : clampElapsed(elapsedMs, question.timeLimitSec)
  return { kind: 'choice', choice, correct, points: pts, answerMs }
}
