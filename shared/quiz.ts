import { z } from 'zod'

// The quiz schema is the single source of truth for question data.
// Types are inferred from it, and every quiz is parsed through it when loaded.
// Objects are strict so a misspelt optional key (say `maxpoints`) fails loudly instead of being dropped.

export const LangSchema = z.enum(['en', 'zh', 'es', 'my'])
export type Lang = z.infer<typeof LangSchema>
export const languageNames: Record<Lang, string> = { en: 'English', zh: '中文', es: 'Español', my: 'မြန်မာ' }
export const languageTag = (lang: Lang) => (lang === 'zh' ? 'zh-Hans' : lang)
export const defaultLanguages: Lang[] = ['en', 'zh']
// Phones and the projector share the same ordered pair.
export const LanguagesSchema = LangSchema.array()
  .length(2)
  .refine((langs) => new Set(langs).size === langs.length, 'Choose different languages')
export const I18nTextSchema = z.record(LangSchema, z.string().trim().min(1))
export type I18nText = z.infer<typeof I18nTextSchema>

export const LatLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})
export type LatLng = z.infer<typeof LatLngSchema>

const MediaSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('image'), src: z.string().min(1), alt: I18nTextSchema.optional() }).strict(),
  z.object({ type: z.literal('video'), src: z.string().min(1), poster: z.string().min(1).optional() }).strict(),
])
export type Media = z.infer<typeof MediaSchema>

const QuestionIdSchema = z.string().min(1).brand<'QuestionId'>()
export type QuestionId = z.infer<typeof QuestionIdSchema>

const questionBase = {
  id: QuestionIdSchema,
  prompt: I18nTextSchema,
  media: MediaSchema.optional(),
  timeLimitSec: z.number().int().min(5).max(180),
  maxPoints: z.number().int().positive().default(1000),
  /** A warm-up round: played and shown like any other, but its points never count. Practice rounds come first. */
  practice: z.boolean().default(false),
}

const MapQuestionSchema = z
  .object({
    ...questionBase,
    kind: z.literal('map'),
    answer: LatLngSchema,
    answerLabel: I18nTextSchema,
    view: z.object({ center: LatLngSchema, zoom: z.number().min(1).max(20) }).strict(),
    /** Pins within this distance score full accuracy. */
    fullRadiusKm: z.number().nonnegative(),
    /** Beyond fullRadiusKm, accuracy decays by a factor of e every falloffKm. */
    falloffKm: z.number().positive(),
    /**
     * Labelled lines of latitude drawn on the guest's map, for hints such as "inside the Arctic Circle"
     * that guests cannot place by themselves.
     */
    guides: z
      .array(z.object({ lat: z.number().min(-89).max(89), label: I18nTextSchema }).strict())
      .max(4)
      .default([]),
  })
  .strict()
export type MapQuestion = z.infer<typeof MapQuestionSchema>

export const CHOICE_LABELS = ['A', 'B', 'C', 'D'] as const
export const MIN_OPTIONS = 2
export const MAX_OPTIONS = CHOICE_LABELS.length

const ChoiceQuestionSchema = z
  .object({
    ...questionBase,
    kind: z.literal('choice'),
    options: z.array(I18nTextSchema).min(MIN_OPTIONS).max(MAX_OPTIONS),
    correctIndex: z.number().int().nonnegative(),
  })
  .strict()
export type ChoiceQuestion = z.infer<typeof ChoiceQuestionSchema>

const QuestionSchema = z.discriminatedUnion('kind', [MapQuestionSchema, ChoiceQuestionSchema])
export type Question = z.infer<typeof QuestionSchema>

export const QuizSchema = z
  .object({
    id: z.string().min(1).brand<'QuizId'>(),
    title: I18nTextSchema,
    languages: LanguagesSchema.default(defaultLanguages),
    questions: z.array(QuestionSchema).min(1),
  })
  .strict()
  .superRefine((quiz, ctx) => {
    const { languages } = quiz
    function requireTranslations(text: I18nText, path: (string | number)[]) {
      for (const lang of languages)
        if (text[lang] === undefined)
          ctx.addIssue({ code: 'custom', path: [...path, lang], message: 'Missing translation' })
    }
    requireTranslations(quiz.title, ['title'])
    const seen = new Set<string>()
    // An empty list already fails `.min(1)`; one message is enough.
    if (quiz.questions.length > 0 && quiz.questions.every((q) => q.practice))
      ctx.addIssue({ code: 'custom', path: ['questions'], message: 'needs at least one scored round' })
    quiz.questions.forEach((q, i) => {
      const base = ['questions', i]
      requireTranslations(q.prompt, [...base, 'prompt'])
      if (q.kind === 'map') requireTranslations(q.answerLabel, [...base, 'answerLabel'])
      else q.options.forEach((option, j) => requireTranslations(option, [...base, 'options', j]))
      if (q.practice && i > 0 && !quiz.questions[i - 1].practice)
        ctx.addIssue({ code: 'custom', path: ['questions', i, 'practice'], message: 'practice rounds must come first' })
      if (seen.has(q.id))
        ctx.addIssue({ code: 'custom', path: ['questions', i, 'id'], message: `duplicate id ${q.id}` })
      seen.add(q.id)
      if (q.kind === 'choice' && q.correctIndex >= q.options.length) {
        ctx.addIssue({ code: 'custom', path: ['questions', i, 'correctIndex'], message: 'correctIndex out of range' })
      }
    })
  })
// Older quizzes and drafts listed phone-only choices after the projector pair.
// Keep their translated text so switching either language restores what was written.
export function restoreLanguagePair<T>(quiz: T): T {
  if (
    quiz &&
    typeof quiz === 'object' &&
    'languages' in quiz &&
    Array.isArray(quiz.languages) &&
    quiz.languages.length > 2
  )
    return { ...quiz, languages: quiz.languages.slice(0, 2) }
  return quiz
}

export const StoredQuizSchema = z.preprocess(restoreLanguagePair, QuizSchema)
export type Quiz = z.infer<typeof QuizSchema>
export type QuizInput = z.input<typeof QuizSchema>

/** How many practice rounds open the quiz. They always come first, so they are indexes 0 … n-1. */
export function practiceRounds(questions: readonly { practice: boolean }[]): number {
  const firstScored = questions.findIndex((q) => !q.practice)
  return firstScored === -1 ? questions.length : firstScored
}
