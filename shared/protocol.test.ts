import { describe, expect, it } from 'vitest'
import { sampleQuiz } from '../server/src/sampleQuiz'
import { CHOICE_LABELS } from './quiz'
import { AnswerSchema, toPublicQuestion } from './protocol'

describe('toPublicQuestion', () => {
  it.each(sampleQuiz.questions.map((q) => [q.id, q] as const))('%s carries no answer fields', (_, q) => {
    const json = JSON.stringify(toPublicQuestion(q))
    expect(json).not.toContain('"answer"')
    expect(json).not.toContain('answerLabel')
    expect(json).not.toContain('correctIndex')
  })
})

it('accepts each displayed choice and rejects a fifth answer', () => {
  expect(CHOICE_LABELS).toEqual(['A', 'B', 'C', 'D'])
  const valid = (choice: number) => AnswerSchema.safeParse({ kind: 'choice', choice }).success
  CHOICE_LABELS.forEach((_, i) => expect(valid(i)).toBe(true))
  expect(valid(CHOICE_LABELS.length)).toBe(false)
})
