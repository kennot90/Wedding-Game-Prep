import { describe, expect, it } from 'vitest'
import { readBrowserQuiz } from './browserQuiz'
import sample from '../../../../public/try.html?raw'

describe('browser quiz handoff', () => {
  it('accepts the actual sample and keeps answers and order when exported as JSON', () => {
    const quiz = readBrowserQuiz(sample)
    expect(quiz.questions).toHaveLength(3)
    expect(quiz.questions[0]).toMatchObject({ kind: 'choice', correctIndex: 2, timeLimitSec: 20 })
    expect(readBrowserQuiz(JSON.stringify(quiz))).toEqual(quiz)
  })
  it('reads only the quiz data, including Chinese text and escaped markup', () => {
    const file =
      '<script>throw Error()</script><script type="application/json" id="wedding">{"title":"林","questions":[{"q":"\\u003c小猫>","a":["甲","乙"],"correct":1}]}</script>'
    expect(readBrowserQuiz(file).questions[0]).toMatchObject({
      prompt: { en: '<小猫>', zh: '<小猫>' },
      correctIndex: 1,
    })
  })
  it('rejects other pages, unreadable files and out-of-range answers', () => {
    for (const bad of ['<h1>Welcome</h1>', '{', sample.replace(/"correct":\s*2/, '"correct":9')]) {
      expect(() => readBrowserQuiz(bad)).toThrow()
    }
  })
})
