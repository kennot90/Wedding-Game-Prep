import { z } from 'zod'
import { defaultLanguages, StoredQuizSchema, type Quiz } from '../../../../../shared/quiz'

const text = z.string().trim().min(1)
const browserQuiz = z.object({
  title: text,
  questions: z.array(z.object({ q: text, a: z.array(text), correct: z.number() })),
})
const both = (value: string) => Object.fromEntries(defaultLanguages.map((lang) => [lang, value]))

/** Read the embedded data as text only. The selected file must never run in the host's browser. */
export function readBrowserQuiz(source: string): Quiz {
  const embedded = /<script type="application\/json" id="wedding">([^<]*)<\/script>/.exec(source)
  const data: unknown = JSON.parse(embedded ? embedded[1] : source)
  const input = embedded ? browserQuiz.parse(data) : null
  const quiz = StoredQuizSchema.parse(
    input
      ? {
          id: 'our-wedding',
          title: both(input.title),
          questions: input.questions.map(({ q, a, correct }, index) => ({
            id: 'q' + (index + 1),
            kind: 'choice',
            prompt: both(q),
            options: a.map(both),
            correctIndex: correct,
            timeLimitSec: 20,
          })),
        }
      : data,
  )
  if (quiz.questions.some((round) => round.media)) throw new Error('Expected a browser quiz')
  return quiz
}
