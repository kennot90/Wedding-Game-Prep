import { slideText, t } from './i18n'
import { describe, expect, it } from 'vitest'
import { LangSchema, QuizSchema, practiceRounds } from './quiz'
import { sampleQuiz } from '../server/src/sampleQuiz'

// Each rejection test starts from a quiz that is first shown to be valid, then breaks exactly one thing,
// and checks the issue points at that thing (so a broken fixture cannot pass by accident).

const text = (en: string) => ({ en, zh: `${en}（中文）` })

function validQuiz() {
  return {
    id: 'test-quiz',
    title: text('Test quiz'),
    questions: [
      {
        id: 'map-1',
        kind: 'map' as const,
        prompt: text('Where?'),
        timeLimitSec: 30,
        answer: { lat: 1.2834, lng: 103.8607 },
        answerLabel: text('Marina Bay Sands'),
        view: { center: { lat: 1.3521, lng: 103.8198 }, zoom: 11 },
        fullRadiusKm: 0.3,
        falloffKm: 3,
      },
      {
        id: 'choice-1',
        kind: 'choice' as const,
        prompt: text('Which?'),
        timeLimitSec: 20,
        options: [text('A'), text('B'), text('C'), text('D')],
        correctIndex: 3,
      },
    ],
  }
}

/** Paths of every issue, joined with dots, e.g. "questions.1.correctIndex". */
function issuePaths(input: unknown): string[] {
  const result = QuizSchema.safeParse(input)
  if (result.success) return []
  return result.error.issues.map((issue) => issue.path.join('.'))
}

describe('QuizSchema', () => {
  it('accepts the valid fixture used by the rejection tests', () => {
    expect(QuizSchema.safeParse(validQuiz()).success).toBe(true)
  })

  describe('sampleQuiz', () => {
    it('parses and round-trips through the schema', () => {
      expect(sampleQuiz.questions.length).toBeGreaterThan(0)
      expect(QuizSchema.safeParse(sampleQuiz).success).toBe(true)
    })

    it('has unique question ids', () => {
      const ids = sampleQuiz.questions.map((q) => q.id)
      expect(new Set(ids).size).toBe(ids.length)
    })

    it('has every supported language on every prompt', () => {
      for (const q of sampleQuiz.questions) {
        for (const lang of LangSchema.options) expect(q.prompt[lang]?.length).toBeGreaterThan(0)
      }
    })

    it('makes the finale worth double and everything else the default 1000', () => {
      const points = Object.fromEntries(sampleQuiz.questions.map((q) => [q.id, q.maxPoints]))
      expect(points).toEqual({
        'practice-merlion': 1000,
        'first-meet': 1000,
        'first-word': 1000,
        'dream-trip': 1000,
        'first-trip': 1000,
        finale: 2000,
      })
    })
  })

  it('defaults maxPoints to 1000 when omitted, for both kinds', () => {
    const quiz = QuizSchema.parse(validQuiz())
    expect(quiz.questions.map((q) => q.maxPoints)).toEqual([1000, 1000])
  })

  it('keeps an explicit maxPoints', () => {
    const input = validQuiz()
    const quiz = QuizSchema.parse({
      ...input,
      questions: [{ ...input.questions[0], maxPoints: 2000 }, input.questions[1]],
    })
    expect(quiz.questions[0].maxPoints).toBe(2000)
  })

  it('rejects zero, negative and fractional maxPoints', () => {
    for (const maxPoints of [0, -1000, 12.5]) {
      const input = validQuiz()
      expect(issuePaths({ ...input, questions: [{ ...input.questions[0], maxPoints }, input.questions[1]] })).toEqual([
        'questions.0.maxPoints',
      ])
    }
  })

  it('rejects duplicate question ids, pointing at the second one', () => {
    const input = validQuiz()
    const dup = { ...input, questions: [input.questions[0], { ...input.questions[1], id: 'map-1' }] }
    expect(issuePaths(dup)).toEqual(['questions.1.id'])
  })

  it('rejects correctIndex equal to the number of options', () => {
    const input = validQuiz()
    const bad = { ...input, questions: [input.questions[0], { ...input.questions[1], correctIndex: 4 }] }
    expect(issuePaths(bad)).toEqual(['questions.1.correctIndex'])
  })

  it('rejects correctIndex past a short option list', () => {
    const input = validQuiz()
    const bad = {
      ...input,
      questions: [input.questions[0], { ...input.questions[1], options: [text('A'), text('B')], correctIndex: 2 }],
    }
    expect(issuePaths(bad)).toEqual(['questions.1.correctIndex'])
  })

  it('rejects negative and fractional correctIndex', () => {
    for (const correctIndex of [-1, 1.5]) {
      const input = validQuiz()
      expect(
        issuePaths({ ...input, questions: [input.questions[0], { ...input.questions[1], correctIndex }] }),
      ).toEqual(['questions.1.correctIndex'])
    }
  })

  it('accepts the last valid correctIndex', () => {
    const input = validQuiz()
    expect(
      issuePaths({ ...input, questions: [input.questions[0], { ...input.questions[1], correctIndex: 3 }] }),
    ).toEqual([])
  })

  it('rejects fewer than 2 or more than 4 options', () => {
    for (const options of [[text('A')], [text('A'), text('B'), text('C'), text('D'), text('E')]]) {
      const input = validQuiz()
      expect(
        issuePaths({ ...input, questions: [input.questions[0], { ...input.questions[1], options, correctIndex: 0 }] }),
      ).toEqual(['questions.1.options'])
    }
  })

  it.each([
    ['answer latitude above 90', { answer: { lat: 90.1, lng: 0 } }, 'questions.0.answer.lat'],
    ['answer latitude below -90', { answer: { lat: -91, lng: 0 } }, 'questions.0.answer.lat'],
    ['answer longitude above 180', { answer: { lat: 0, lng: 180.5 } }, 'questions.0.answer.lng'],
    ['answer longitude below -180', { answer: { lat: 0, lng: -190 } }, 'questions.0.answer.lng'],
    [
      'view centre latitude out of range',
      { view: { center: { lat: 100, lng: 0 }, zoom: 3 } },
      'questions.0.view.center.lat',
    ],
    [
      'view centre longitude out of range',
      { view: { center: { lat: 0, lng: 200 }, zoom: 3 } },
      'questions.0.view.center.lng',
    ],
  ])('rejects %s', (_name, override, path) => {
    const input = validQuiz()
    expect(issuePaths({ ...input, questions: [{ ...input.questions[0], ...override }, input.questions[1]] })).toEqual([
      path,
    ])
  })

  it('accepts the exact lat/lng bounds', () => {
    for (const answer of [
      { lat: 90, lng: 180 },
      { lat: -90, lng: -180 },
    ]) {
      const input = validQuiz()
      expect(issuePaths({ ...input, questions: [{ ...input.questions[0], answer }, input.questions[1]] })).toEqual([])
    }
  })

  it('rejects a missing zh translation on a prompt', () => {
    const input = validQuiz()
    const bad = { ...input, questions: [{ ...input.questions[0], prompt: { en: 'Where?' } }, input.questions[1]] }
    expect(issuePaths(bad)).toEqual(['questions.0.prompt.zh'])
  })

  it('rejects an empty zh translation on a prompt', () => {
    const input = validQuiz()
    const bad = {
      ...input,
      questions: [{ ...input.questions[0], prompt: { en: 'Where?', zh: '' } }, input.questions[1]],
    }
    expect(issuePaths(bad)).toEqual(['questions.0.prompt.zh'])
  })

  it('rejects a missing zh translation on the answer label', () => {
    const input = validQuiz()
    const bad = {
      ...input,
      questions: [{ ...input.questions[0], answerLabel: { en: 'Marina Bay Sands' } }, input.questions[1]],
    }
    expect(issuePaths(bad)).toEqual(['questions.0.answerLabel.zh'])
  })

  it('rejects a missing zh translation on a choice option', () => {
    const input = validQuiz()
    const options = [text('A'), { en: 'B' }, text('C'), text('D')]
    expect(issuePaths({ ...input, questions: [input.questions[0], { ...input.questions[1], options }] })).toEqual([
      'questions.1.options.1.zh',
    ])
  })

  it('rejects a missing zh translation on the quiz title', () => {
    expect(issuePaths({ ...validQuiz(), title: { en: 'Test quiz' } })).toEqual(['title.zh'])
  })

  it('rejects a missing en translation too', () => {
    const input = validQuiz()
    const bad = { ...input, questions: [{ ...input.questions[0], prompt: { zh: '哪里？' } }, input.questions[1]] }
    expect(issuePaths(bad)).toEqual(['questions.0.prompt.en'])
  })

  it('rejects an empty question list', () => {
    expect(issuePaths({ ...validQuiz(), questions: [] })).toEqual(['questions'])
  })

  it('rejects time limits outside 5 to 180 seconds', () => {
    for (const timeLimitSec of [4, 181, 0, 10.5]) {
      const input = validQuiz()
      expect(
        issuePaths({ ...input, questions: [{ ...input.questions[0], timeLimitSec }, input.questions[1]] }),
      ).toEqual(['questions.0.timeLimitSec'])
    }
  })

  it('rejects a negative fullRadiusKm and a non-positive falloffKm', () => {
    const input = validQuiz()
    expect(
      issuePaths({ ...input, questions: [{ ...input.questions[0], fullRadiusKm: -1 }, input.questions[1]] }),
    ).toEqual(['questions.0.fullRadiusKm'])
    expect(issuePaths({ ...input, questions: [{ ...input.questions[0], falloffKm: 0 }, input.questions[1]] })).toEqual([
      'questions.0.falloffKm',
    ])
  })

  it('rejects an unknown question kind', () => {
    const input = validQuiz()
    expect(issuePaths({ ...input, questions: [{ ...input.questions[0], kind: 'photo' }, input.questions[1]] })).toEqual(
      ['questions.0.kind'],
    )
  })
})

describe('strict keys', () => {
  it('rejects a misspelt optional key instead of silently dropping it', () => {
    const quiz = validQuiz()
    expect(QuizSchema.safeParse(quiz).success).toBe(true)
    Object.assign(quiz.questions[0], { maxpoints: 2000 })
    expect(QuizSchema.safeParse(quiz).success).toBe(false)
  })
})

describe('practice rounds', () => {
  const practice = (quiz: ReturnType<typeof validQuiz>, ...flags: boolean[]) => ({
    ...quiz,
    questions: quiz.questions.map((q, i) => ({ ...q, practice: flags[i] ?? false })),
  })

  it('defaults to scored and counts the practice rounds that open the quiz', () => {
    const parsed = QuizSchema.parse(validQuiz())
    expect(parsed.questions.map((q) => q.practice)).toEqual([false, false])
    expect(practiceRounds(parsed.questions)).toBe(0)
    expect(practiceRounds(QuizSchema.parse(practice(validQuiz(), true)).questions)).toBe(1)
    expect(practiceRounds(sampleQuiz.questions)).toBe(1)
  })

  it('rejects a practice round after a scored one, pointing at it', () => {
    expect(issuePaths(practice(validQuiz(), false, true))).toEqual(['questions.1.practice'])
  })

  it('rejects a quiz of practice rounds only', () => {
    const result = QuizSchema.safeParse(practice(validQuiz(), true, true))
    expect(result.success ? [] : result.error.issues.map((i) => [i.path.join('.'), i.message])).toEqual([
      ['questions', 'needs at least one scored round'],
    ])
  })
})

describe('map guide lines', () => {
  it('defaults to none and keeps a labelled latitude, which phones receive', async () => {
    const { toPublicQuestion } = await import('./protocol')
    const base = QuizSchema.parse(validQuiz())
    const map = base.questions.find((q) => q.kind === 'map')
    expect(map?.kind === 'map' && map.guides).toEqual([])
    const withGuide = QuizSchema.parse({
      ...validQuiz(),
      questions: validQuiz().questions.map((q) =>
        q.kind === 'map' ? { ...q, guides: [{ lat: 66.5636, label: { en: 'Arctic Circle', zh: '北极圈' } }] } : q,
      ),
    })
    const q = withGuide.questions.find((x) => x.kind === 'map')
    const pub = q && toPublicQuestion(q)
    expect(pub?.kind === 'map' && pub.guides[0]?.label.zh).toBe('北极圈')
    expect(() =>
      QuizSchema.parse({
        ...validQuiz(),
        questions: validQuiz().questions.map((x) =>
          x.kind === 'map' ? { ...x, guides: [{ lat: 95, label: { en: 'x', zh: 'x' } }] } : x,
        ),
      }),
    ).toThrow()
  })
})

it('requires exactly two distinct supported quiz languages', () => {
  for (const languages of [['en'], ['en', 'en'], ['en', 'unknown'], ['en', 'zh', 'es'], ['en', 'zh', 'es', 'my']]) {
    expect(QuizSchema.safeParse({ ...sampleQuiz, languages }).success).toBe(false)
  }
})

it('shows earned points in each phone language', () => {
  for (const lang of LangSchema.options) expect(t(lang, 'thisRound', { points: 672 })).toContain('672')
})

it('resolves the language pair for older quizzes when loading them', () => {
  expect(QuizSchema.parse(validQuiz()).languages).toEqual(['en', 'zh'])
})

it('prefers an available wedding translation over an unrelated English caption', () => {
  const title = { en: 'Welcome', es: 'Bienvenidos' }
  expect(slideText(['my', 'es'], title)).toBe('Bienvenidos')
  expect(slideText(['es', 'en'], title)).toBe('Bienvenidos')
  expect(slideText(['my', 'zh'], title)).toBe('Welcome')
})
