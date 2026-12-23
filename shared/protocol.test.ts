import { describe, expect, it } from 'vitest'
import { sampleQuiz } from '../server/src/sampleQuiz'
import { toPublicQuestion } from './protocol'

describe('toPublicQuestion', () => {
  it.each(sampleQuiz.questions.map((q) => [q.id, q] as const))('%s carries no answer fields', (_, q) => {
    const json = JSON.stringify(toPublicQuestion(q))
    expect(json).not.toContain('"answer"')
    expect(json).not.toContain('answerLabel')
    expect(json).not.toContain('correctIndex')
  })
})
