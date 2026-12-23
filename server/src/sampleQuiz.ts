import { QuizSchema, type QuizInput } from '../../shared/quiz'

// Placeholder questions for a fresh install and the tests. Write your own in content/quiz.json or the /admin editor.
const sample: QuizInput = {
  id: 'sample',
  title: { en: 'Our Story', zh: '我们的故事' },
  questions: [
    {
      id: 'practice-merlion',
      kind: 'map',
      practice: true,
      prompt: { en: 'Practice round! Drop a pin on the Merlion.', zh: '练习题！请在鱼尾狮的位置放一个图钉。' },
      timeLimitSec: 30,
      answer: { lat: 1.2868, lng: 103.8545 },
      answerLabel: { en: 'Merlion Park', zh: '鱼尾狮公园' },
      view: { center: { lat: 1.3521, lng: 103.8198 }, zoom: 11 },
      fullRadiusKm: 0.3,
      falloffKm: 3,
    },
    {
      id: 'first-meet',
      kind: 'map',
      prompt: { en: 'Where did we first meet?', zh: '我们第一次见面在哪里？' },
      timeLimitSec: 45,
      answer: { lat: 1.2834, lng: 103.8607 },
      answerLabel: { en: 'Marina Bay Sands', zh: '滨海湾金沙' },
      view: { center: { lat: 1.3521, lng: 103.8198 }, zoom: 11 },
      fullRadiusKm: 0.3,
      falloffKm: 3,
    },
    {
      id: 'first-word',
      kind: 'choice',
      prompt: { en: 'Who said "I love you" first?', zh: '谁先说"我爱你"？' },
      timeLimitSec: 20,
      options: [
        { en: 'The groom', zh: '新郎' },
        { en: 'The bride', zh: '新娘' },
        { en: 'Both at once', zh: '同时说的' },
        { en: 'Still waiting', zh: '还在等' },
      ],
      correctIndex: 1,
    },
    {
      id: 'dream-trip',
      kind: 'map',
      prompt: { en: 'Where is our dream holiday?', zh: '我们梦想中的旅行地是哪里？' },
      timeLimitSec: 45,
      answer: { lat: 48.8584, lng: 2.2945 },
      answerLabel: { en: 'Eiffel Tower, Paris', zh: '巴黎埃菲尔铁塔' },
      view: { center: { lat: 20, lng: 20 }, zoom: 2 },
      fullRadiusKm: 2,
      falloffKm: 400,
    },
    {
      id: 'first-trip',
      kind: 'map',
      prompt: { en: 'Our first trip together. Where is this?', zh: '我们第一次一起旅行。这是哪里？' },
      timeLimitSec: 45,
      answer: { lat: 34.9671, lng: 135.7727 },
      answerLabel: { en: 'Fushimi Inari, Kyoto', zh: '京都伏见稻荷大社' },
      view: { center: { lat: 20, lng: 110 }, zoom: 3 },
      fullRadiusKm: 5,
      falloffKm: 300,
    },
    {
      id: 'finale',
      kind: 'choice',
      prompt: { en: 'Double points! How many years have we been together?', zh: '双倍积分！我们在一起多少年了？' },
      timeLimitSec: 20,
      maxPoints: 2000,
      options: [
        { en: '3', zh: '3 年' },
        { en: '5', zh: '5 年' },
        { en: '7', zh: '7 年' },
      ],
      correctIndex: 2,
    },
  ],
}

export const sampleQuiz = QuizSchema.parse(sample)
