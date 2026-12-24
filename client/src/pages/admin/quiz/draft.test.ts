import { describe, expect, it } from 'vitest'
import {
  CLOSENESS,
  applyCloseness,
  checkDraft,
  copyRound,
  hasTypeSpecificWork,
  switchKind,
  describeProblem,
  matchingCloseness,
  moveRound,
  newChoiceRound,
  newMapRound,
  placeAnswer,
  removeOption,
  splitPath,
  startCenter,
  type QuizDraft,
} from './draft'

const marinaBay = { lat: 1.2834, lng: 103.8607 }

function filledMapRound() {
  const round = placeAnswer(newMapRound(), marinaBay)
  return {
    ...round,
    prompt: { en: 'Where did we first meet?', zh: '我们第一次见面在哪里？' },
    answerLabel: { en: 'Marina Bay Sands', zh: '滨海湾金沙' },
  }
}

const quizOf = (...questions: QuizDraft['questions']): QuizDraft => ({
  id: 'our-story',
  title: { en: 'Our Story', zh: '我们的故事' },
  questions,
})

describe('starting view', () => {
  it('opens near the answer but never centred on it, and keeps the pin on screen', () => {
    for (const preset of CLOSENESS) {
      for (const answer of [marinaBay, { lat: 48.8584, lng: 2.2945 }, { lat: -33.8568, lng: 151.2153 }]) {
        const center = startCenter(answer, preset.zoom)
        // Degrees of longitude across one 512 px map tile; a 360 px phone map shows 0.7 of a tile.
        const tile = 360 / 2 ** preset.zoom
        expect(center).not.toEqual(answer)
        expect(Math.abs(center.lng - answer.lng)).toBeLessThanOrEqual(0.25 * tile)
        expect(Math.abs(center.lat - answer.lat)).toBeLessThanOrEqual(0.25 * tile)
      }
    }
  })

  it('moves with the pin and with the preset, which also sets the scoring distances', () => {
    const round = filledMapRound()
    expect(round.view.center).toEqual(startCenter(marinaBay, round.view.zoom))
    const country = applyCloseness(round, CLOSENESS[2])
    expect(country).toMatchObject({ fullRadiusKm: 25, falloffKm: 300, view: { zoom: 5 } })
    expect(country.view.center).toEqual(startCenter(marinaBay, 5))
    expect(matchingCloseness(country)?.id).toBe('country')
    expect(matchingCloseness({ ...country, falloffKm: 301 })).toBeUndefined()
  })
})

describe('round list', () => {
  it('moves rounds up and down and ignores moves off the ends', () => {
    const [a, b, c] = [newMapRound(), newChoiceRound(), newMapRound()]
    expect(moveRound([a, b, c], 1, -1)).toEqual([b, a, c])
    expect(moveRound([a, b, c], 1, 1)).toEqual([a, c, b])
    expect(moveRound([a, b, c], 0, -1)).toEqual([a, b, c])
    expect(moveRound([a, b, c], 2, 1)).toEqual([a, b, c])
  })

  it('keeps the correct choice pointing at the same option when another is removed', () => {
    const round = {
      ...newChoiceRound(),
      prompt: { en: 'Who cooks?', zh: '谁做饭？' },
      options: ['Groom', 'Bride', 'Both'].map((en) => ({ en, zh: en })),
      correctIndex: 2,
    }
    expect(removeOption(round, 0)).toMatchObject({ correctIndex: 1, options: [{ en: 'Bride' }, { en: 'Both' }] })
    expect(removeOption(round, 2).correctIndex).toBe(-1)
    expect(checkDraft(quizOf(removeOption(round, 2)))).toMatchObject({
      ok: false,
      problems: [{ field: 'correctIndex', message: 'Pick which option is correct.' }],
    })
    expect(removeOption({ ...round, correctIndex: 0 }, 1).correctIndex).toBe(0)
  })
})

describe('checking the quiz before saving', () => {
  it('passes a complete quiz and trims stray spaces', () => {
    const round = { ...filledMapRound(), answerLabel: { en: ' Marina Bay Sands ', zh: '滨海湾金沙' } }
    const checked = checkDraft(quizOf(round))
    expect(checked.ok).toBe(true)
    if (checked.ok) expect(checked.quiz.questions[0]).toMatchObject({ answerLabel: { en: 'Marina Bay Sands' } })
  })

  it('names each missing translation, the missing pin and the round it is in', () => {
    const choice = { ...newChoiceRound(), prompt: { en: 'Who said it first?', zh: '   ' } }
    choice.options = [
      { en: 'Groom', zh: '新郎' },
      { en: 'Bride', zh: '' },
    ]
    const checked = checkDraft(
      quizOf(filledMapRound(), { ...newMapRound(), prompt: { en: 'Where?', zh: '哪里？' } }, choice),
    )
    expect(checked.ok).toBe(false)
    if (checked.ok) return
    const texts = checked.problems.map((p) => p.text)
    expect(texts).toContain('Round 2: The English answer name is missing.')
    expect(texts).toContain('Round 2: The 中文 answer name is missing.')
    expect(texts).toContain(
      'Round 2: Set the answer pin: tap the map, search for a place, or upload a photo with a location.',
    )
    expect(texts).toContain('Round 3: The 中文 question is missing.')
    expect(texts).toContain('Round 3: The 中文 option 2 is missing.')
    expect(checked.problems.every((p) => p.round === 1 || p.round === 2)).toBe(true)
    expect(checked.problems.find((p) => p.text.includes('option 2'))?.field).toBe('options.1.zh')
  })

  it('reads the server’s dotted issue paths the same way', () => {
    expect(describeProblem(splitPath('questions.0.prompt.zh'), 'String must contain at least 1 character(s)')).toEqual({
      round: 0,
      field: 'prompt.zh',
      message: 'The 中文 question is missing.',
      text: 'Round 1: The 中文 question is missing.',
    })
    expect(checkDraft(quizOf()).ok).toBe(false)
  })
})

describe('copy and change type', () => {
  it('copies a round right after the original with a new id', () => {
    const rounds = [newMapRound(), newChoiceRound()]
    const { rounds: next, copy } = copyRound(rounds, 0)
    expect(next.map((r) => r.id)).toEqual([rounds[0].id, copy.id, rounds[1].id])
    expect(copy.id).not.toBe(rounds[0].id)
    expect({ ...copy, id: '' }).toEqual({ ...rounds[0], id: '' })
  })

  it('keeps the question, photo, time and points when switching type', () => {
    const map = {
      ...newMapRound(),
      prompt: { en: 'Who is this baby?', zh: '这个宝宝是谁？' },
      media: { type: 'image' as const, src: '/media/quiz/baby.webp' },
      timeLimitSec: 30,
      maxPoints: 2000,
    }
    const choice = switchKind(map, 'choice')
    expect(choice).toMatchObject({
      kind: 'choice',
      id: map.id,
      prompt: map.prompt,
      media: map.media,
      timeLimitSec: 30,
      maxPoints: 2000,
    })
    expect(switchKind(choice, 'map')).toMatchObject({ kind: 'map', answer: null, media: map.media })
  })

  it('knows when switching would lose work', () => {
    expect(hasTypeSpecificWork(newMapRound())).toBe(false)
    expect(hasTypeSpecificWork(placeAnswer(newMapRound(), { lat: 1, lng: 2 }))).toBe(true)
    expect(hasTypeSpecificWork(applyCloseness(newMapRound(), CLOSENESS[3]))).toBe(true)
    const choice = newChoiceRound()
    expect(hasTypeSpecificWork(choice)).toBe(false)
    expect(
      hasTypeSpecificWork({
        ...choice,
        options: [
          { en: 'Sam', zh: '' },
          { en: '', zh: '' },
        ],
      }),
    ).toBe(true)
  })
})

describe('practice rounds', () => {
  const filledChoice = () => ({
    ...newChoiceRound(),
    prompt: { en: 'Who said it first?', zh: '谁先说的？' },
    options: [
      { en: 'Groom', zh: '新郎' },
      { en: 'Bride', zh: '新娘' },
    ],
  })

  it('saves the practice flag, and keeps it through copy and change of type', () => {
    const practice = { ...filledMapRound(), practice: true }
    const checked = checkDraft(quizOf(practice, filledChoice()))
    expect(checked.ok && checked.quiz.questions.map((q) => q.practice)).toEqual([true, false])
    expect(copyRound([practice], 0).copy.practice).toBe(true)
    expect(switchKind(practice, 'choice').practice).toBe(true)
    expect(newMapRound().practice).toBe(false)
  })

  it('points at a practice round placed after a scored one, here and from the server', () => {
    const checked = checkDraft(quizOf(filledChoice(), { ...filledMapRound(), practice: true }))
    expect(checked.ok).toBe(false)
    if (checked.ok) return
    expect(checked.problems).toEqual([
      expect.objectContaining({
        round: 1,
        field: 'practice',
        text: expect.stringMatching(/^Round 2: Practice rounds must come first/),
      }),
    ])
    expect(describeProblem(splitPath('questions.1.practice'), 'practice rounds must come first')).toEqual(
      checked.problems[0],
    )
  })

  it('asks for a scored round when every round is practice', () => {
    const checked = checkDraft(quizOf({ ...filledMapRound(), practice: true }))
    expect(checked.ok ? [] : checked.problems.map((p) => p.text)).toEqual([
      'Every round is a practice round. Untick “Practice round” on at least one.',
    ])
  })
})

it('saves a Spanish and Burmese quiz without English or Chinese and checks extra phone translations', () => {
  const title = { es: 'Nuestra historia', my: 'တို့နှစ်ယောက်ရဲ့ ဇာတ်လမ်း' }
  const prompt = { es: '¿Dónde?', my: 'ဘယ်မှာလဲ။' }
  const answerLabel = { es: ' París ', my: 'ပါရီ' }
  const draft: QuizDraft = { ...quizOf({ ...filledMapRound(), prompt, answerLabel }), title, languages: ['es', 'my'] }
  const result = checkDraft(draft)
  expect(result).toMatchObject({
    ok: true,
    quiz: { languages: ['es', 'my'], questions: [{ prompt, answerLabel: { es: 'París', my: 'ပါရီ' } }] },
  })
  const missing = checkDraft({ ...draft, languages: ['es', 'my', 'en'] })
  expect(missing.ok).toBe(false)
  if (!missing.ok)
    expect(missing.problems.map((p) => p.field)).toEqual(
      expect.arrayContaining(['title.en', 'prompt.en', 'answerLabel.en']),
    )
})
