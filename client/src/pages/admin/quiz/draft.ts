import {
  LangSchema,
  defaultLanguages,
  MIN_OPTIONS,
  MAX_OPTIONS,
  languageNames,
  type Lang,
  QuizSchema,
  type I18nText,
  type LatLng,
  type Quiz,
  type QuizInput,
} from '../../../../../shared/quiz'

// The host's unsaved quiz on /admin. Plain data shaped like quiz.json, so QuizSchema checks it as is.

type QuestionInput = QuizInput['questions'][number]
export type ChoiceRoundDraft = Extract<QuestionInput, { kind: 'choice' }>
/** A new map round has no answer until the host taps the map, searches, or uploads a photo with GPS. */
export type MapRoundDraft = Omit<Extract<QuestionInput, { kind: 'map' }>, 'answer'> & { answer: LatLng | null }
export type RoundDraft = MapRoundDraft | ChoiceRoundDraft
export type QuizDraft = Omit<QuizInput, 'questions'> & { questions: RoundDraft[] }

export const NORMAL_POINTS = 1000
export const DOUBLE_POINTS = 2000

export interface Closeness {
  id: string
  label: string
  fullRadiusKm: number
  falloffKm: number
  zoom: number
}

export const CLOSENESS: Closeness[] = [
  { id: 'neighbourhood', label: 'Same neighbourhood', fullRadiusKm: 0.3, falloffKm: 3, zoom: 12 },
  { id: 'city', label: 'Same city', fullRadiusKm: 2, falloffKm: 25, zoom: 10 },
  { id: 'country', label: 'Same country', fullRadiusKm: 25, falloffKm: 300, zoom: 5 },
  { id: 'world', label: 'Anywhere in the world', fullRadiusKm: 100, falloffKm: 1500, zoom: 2 },
]

const empty = (): I18nText => ({})
// Not crypto.randomUUID: it is missing over plain http, which is how a phone on the venue wifi reaches /admin.
const roundId = () => `round-${Math.random().toString(36).slice(2, 10)}`

export function newMapRound(): MapRoundDraft {
  const city = CLOSENESS[1]
  return {
    id: roundId(),
    kind: 'map',
    prompt: empty(),
    timeLimitSec: 45,
    maxPoints: NORMAL_POINTS,
    practice: false,
    answer: null,
    answerLabel: empty(),
    view: { center: { lat: 20, lng: 0 }, zoom: city.zoom },
    fullRadiusKm: city.fullRadiusKm,
    falloffKm: city.falloffKm,
  }
}

export function newChoiceRound(): ChoiceRoundDraft {
  return {
    id: roundId(),
    kind: 'choice',
    prompt: empty(),
    timeLimitSec: 20,
    maxPoints: NORMAL_POINTS,
    practice: false,
    options: Array.from({ length: MIN_OPTIONS }, empty),
    correctIndex: 0,
  }
}

/**
 * Where guests' maps open. Phones receive this view, so it must not sit on the answer. Snapping to a grid
 * moves the centre off the pin by a different amount each time. A cell is half a 512 px map tile, so the
 * pin stays within about 128 px of the centre: on screen even on a 360 px phone. Latitude cells shrink
 * with cos(lat) because the map stretches them towards the poles.
 */
export function startCenter(answer: LatLng, zoom: number): LatLng {
  const cell = 180 / 2 ** zoom
  const latCell = cell * Math.max(0.2, Math.cos((answer.lat * Math.PI) / 180))
  const snap = (value: number, size: number) => (Math.floor(value / size) + 0.5) * size
  const lat = Math.min(80, Math.max(-80, snap(answer.lat, latCell)))
  const lng = ((((snap(answer.lng, cell) + 180) % 360) + 360) % 360) - 180
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) }
}

/** Six decimals is about 10 cm, plenty for a pin, and keeps quiz.json readable. */
const roundTo6 = (n: number) => Number(n.toFixed(6))

export function placeAnswer(round: MapRoundDraft, position: LatLng): MapRoundDraft {
  const answer = { lat: roundTo6(position.lat), lng: roundTo6(position.lng) }
  return { ...round, answer, view: { ...round.view, center: startCenter(answer, round.view.zoom) } }
}

export function setZoom(round: MapRoundDraft, zoom: number): MapRoundDraft {
  const center = round.answer && Number.isFinite(zoom) ? startCenter(round.answer, zoom) : round.view.center
  return { ...round, view: { center, zoom } }
}

export function applyCloseness(round: MapRoundDraft, preset: Closeness): MapRoundDraft {
  return { ...setZoom(round, preset.zoom), fullRadiusKm: preset.fullRadiusKm, falloffKm: preset.falloffKm }
}

export function matchingCloseness(round: MapRoundDraft): Closeness | undefined {
  return CLOSENESS.find(
    (p) => p.fullRadiusKm === round.fullRadiusKm && p.falloffKm === round.falloffKm && p.zoom === round.view.zoom,
  )
}

export function moveRound(rounds: RoundDraft[], index: number, by: -1 | 1): RoundDraft[] {
  const target = index + by
  if (target < 0 || target >= rounds.length) return rounds
  const next = [...rounds]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

/** A copy placed right after the original, with its own id, so a similar round is quick to make. */
export function copyRound(rounds: RoundDraft[], index: number): { rounds: RoundDraft[]; copy: RoundDraft } {
  const copy = { ...structuredClone(rounds[index]), id: roundId() }
  return { rounds: [...rounds.slice(0, index + 1), copy, ...rounds.slice(index + 1)], copy }
}

/** True when switching type would throw away something the host typed or placed. */
export function hasTypeSpecificWork(round: RoundDraft): boolean {
  if (round.kind === 'map') {
    const fresh = newMapRound()
    return (
      round.answer !== null ||
      Object.values(round.answerLabel).some(Boolean) ||
      round.fullRadiusKm !== fresh.fullRadiusKm ||
      round.falloffKm !== fresh.falloffKm ||
      round.view.zoom !== fresh.view.zoom
    )
  }
  return round.options.some((o) => Object.values(o).some(Boolean))
}

/** Turns a round into the other type. The question, photo, time limit, points and practice flag carry over. */
export function switchKind(round: RoundDraft, kind: RoundDraft['kind']): RoundDraft {
  if (round.kind === kind) return round
  const fresh = kind === 'map' ? newMapRound() : newChoiceRound()
  const kept = {
    id: round.id,
    prompt: round.prompt,
    timeLimitSec: round.timeLimitSec,
    maxPoints: round.maxPoints,
    practice: round.practice,
  }
  return { ...fresh, ...kept, ...(round.media ? { media: round.media } : {}) }
}

/** No option is marked correct. Saving is blocked until the host picks one. */
export const NO_CORRECT_OPTION = -1

/** Removing the correct option leaves none marked, rather than quietly making another one correct. */
export function removeOption(round: ChoiceRoundDraft, index: number): ChoiceRoundDraft {
  const options = round.options.filter((_, i) => i !== index)
  const correctIndex =
    round.correctIndex === index
      ? NO_CORRECT_OPTION
      : round.correctIndex > index
        ? round.correctIndex - 1
        : round.correctIndex
  return { ...round, options, correctIndex }
}

function trimText(text: I18nText, languages: Lang[]): I18nText {
  const result: I18nText = {}
  for (const lang of LangSchema.options) {
    const value = text[lang]?.trim()
    if (value || languages.includes(lang)) result[lang] = value ?? ''
  }
  return result
}

function trimRound(round: RoundDraft, languages: Lang[]): RoundDraft {
  const trimmed = (text: I18nText) => trimText(text, languages)
  const prompt = trimmed(round.prompt)
  switch (round.kind) {
    case 'map':
      return { ...round, prompt, answerLabel: trimmed(round.answerLabel) }
    case 'choice':
      return { ...round, prompt, options: round.options.map(trimmed) }
    default: {
      const exhaustive: never = round
      return exhaustive
    }
  }
}

/** One problem for the host to fix. `field` is the path inside its round, e.g. `prompt.zh`. */
export interface QuizProblem {
  round: number | null
  field: string
  /** Shown next to the field. */
  message: string
  /** Shown in the list under "Save quiz", naming the round. */
  text: string
}

export type Checked = { ok: true; quiz: Quiz } | { ok: false; problems: QuizProblem[] }

export const draftLanguages = (draft: QuizDraft) => draft.languages ?? defaultLanguages

export function checkDraft(draft: QuizDraft): Checked {
  const languages = draftLanguages(draft)
  const result = QuizSchema.safeParse({
    ...draft,
    title: trimText(draft.title, languages),
    questions: draft.questions.map((round) => trimRound(round, languages)),
  })
  if (result.success) return { ok: true, quiz: result.data }
  return { ok: false, problems: result.error.issues.map((i) => describeProblem(i.path, i.message)) }
}

const LANGUAGE: Record<string, string> = languageNames
/** QuizSchema's message for a quiz of practice rounds only, which shares the `questions` path with an empty quiz. */
const SCORED_ROUND_NEEDED = 'needs at least one scored round'

function textName(path: (string | number)[]): string {
  const [first, second] = path
  if (first === 'prompt') return 'question'
  if (first === 'answerLabel') return 'answer name'
  if (first === 'options' && typeof second === 'number') return `option ${second + 1}`
  if (first === 'title') return 'quiz title'
  return path.join(' ')
}

function fieldText(field: (string | number)[], message: string): string {
  const last = field[field.length - 1]
  if (typeof last === 'string' && last in LANGUAGE) return `The ${LANGUAGE[last]} ${textName(field)} is missing.`
  switch (field.join('.')) {
    case 'answer':
      return 'Set the answer pin: tap the map, search for a place, or upload a photo with a location.'
    case 'timeLimitSec':
      return 'The time limit must be a whole number from 5 to 180 seconds.'
    case 'correctIndex':
      return 'Pick which option is correct.'
    case 'options':
      return 'A choice round needs ' + MIN_OPTIONS + ' to ' + MAX_OPTIONS + ' options.'
    case 'fullRadiusKm':
      return 'The full-points distance must be 0 km or more.'
    case 'falloffKm':
      return 'The fall-off distance must be more than 0 km.'
    case 'view.zoom':
      return 'The starting zoom must be from 1 to 20.'
    case 'questions':
      return message === SCORED_ROUND_NEEDED
        ? 'Every round is a practice round. Untick “Practice round” on at least one.'
        : 'The quiz needs at least one round.'
    case 'practice':
      return 'Practice rounds must come first. Move this round above the scored rounds, or untick “Practice round”.'
    default:
      return `${field.join('.')}: ${message}`
  }
}

/** Turns a schema issue (from this page or the server) into a sentence naming the round and field. */
export function describeProblem(path: (string | number)[], message: string): QuizProblem {
  const [top, index, ...field] = path
  if (top === 'questions' && typeof index === 'number') {
    const text = fieldText(field, message)
    return { round: index, field: field.join('.'), message: text, text: `Round ${index + 1}: ${text}` }
  }
  const text = fieldText(path, message)
  return { round: null, field: path.join('.'), message: text, text }
}

/** The server sends paths joined with dots; array positions come back as numbers. */
export function splitPath(path: string): (string | number)[] {
  return path === '' ? [] : path.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
}
