import { describe, expect, it } from 'vitest'
import { readBrowserQuiz } from './browserQuiz'
import { sampleQuiz } from '../../../../../server/src/sampleQuiz'

// Couples may still have a playable copy saved by the original offline editor.
const sample = `<script type="application/json" id="wedding">
      {
        "title": "Alex & Sam",
        "sample": true,
        "questions": [
          {
            "q": "Where did we go on our first date?",
            "a": ["A rooftop café", "The night safari", "A hawker centre", "A pottery class"],
            "correct": 2
          },
          {
            "q": "Who said “I love you” first?",
            "a": ["Alex", "Sam", "Both at once"],
            "correct": 1
          },
          {
            "q": "What nearly gave away the proposal?",
            "a": ["A suspiciously nice shirt", "A calendar invite", "An excited mum", "The ring box bulge"],
            "correct": 0
          }
        ]
      }
    </script>`

describe('browser quiz handoff', () => {
  it('accepts a saved HTML quiz and keeps answers and order when exported as JSON', () => {
    const quiz = readBrowserQuiz(sample)
    expect(quiz.questions).toHaveLength(3)
    expect(quiz.questions[0]).toMatchObject({ kind: 'choice', correctIndex: 2, timeLimitSec: 20 })
    expect(readBrowserQuiz(JSON.stringify(quiz))).toEqual(quiz)
  })
  it('imports the mixed practice, map and choice rounds but refuses linked media', () => {
    expect(readBrowserQuiz(JSON.stringify(sampleQuiz))).toEqual(sampleQuiz)
    const withPhoto = { ...sampleQuiz.questions[0], media: { type: 'image', src: 'https://example.com/photo.jpg' } }
    expect(() =>
      readBrowserQuiz(JSON.stringify({ ...sampleQuiz, questions: [withPhoto, ...sampleQuiz.questions.slice(1)] })),
    ).toThrow()
  })
  it('opens older multilingual quizzes with the original pair and keeps unused translations', () => {
    const oldQuiz = { ...sampleQuiz, languages: ['my', 'es', 'zh', 'en'] }
    const quiz = readBrowserQuiz(JSON.stringify(oldQuiz))
    expect(quiz.languages).toEqual(['my', 'es'])
    expect(quiz.title).toEqual(oldQuiz.title)
    expect(quiz.questions).toEqual(oldQuiz.questions)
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
