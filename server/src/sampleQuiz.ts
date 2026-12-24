import { QuizSchema, type QuizInput } from '../../shared/quiz'

// Placeholder questions for a fresh install and the tests. Write your own in content/quiz.json or the /admin editor.
const sample: QuizInput = {
  id: 'sample',
  languages: ['en', 'zh', 'es', 'my'],
  title: { en: 'Our Story', zh: '我们的故事', es: 'Nuestra historia', my: 'တို့နှစ်ယောက်ရဲ့ ဇာတ်လမ်း' },
  questions: [
    {
      id: 'practice-merlion',
      kind: 'map',
      practice: true,
      prompt: {
        en: 'Practice round! Drop a pin on the Merlion.',
        zh: '练习题！请在鱼尾狮的位置放一个图钉。',
        es: '¡Ronda de práctica! Marca el Merlión en el mapa.',
        my: 'လေ့ကျင့်ကြည့်ရအောင်။ မာလိုင်ယွန်ရုပ်တုရှိတဲ့နေရာကို ထောက်ပါ။',
      },
      timeLimitSec: 30,
      answer: { lat: 1.2868, lng: 103.8545 },
      answerLabel: { en: 'Merlion Park', zh: '鱼尾狮公园', es: 'Parque del Merlión', my: 'မာလိုင်ယွန်ပန်းခြံ' },
      view: { center: { lat: 1.3521, lng: 103.8198 }, zoom: 11 },
      fullRadiusKm: 0.3,
      falloffKm: 3,
    },
    {
      id: 'first-meet',
      kind: 'map',
      prompt: {
        en: 'Where did we first meet?',
        zh: '我们第一次见面在哪里？',
        es: '¿Dónde nos conocimos?',
        my: 'တို့နှစ်ယောက် ဘယ်မှာ စတွေ့ခဲ့ကြလဲ။',
      },
      timeLimitSec: 45,
      answer: { lat: 1.2834, lng: 103.8607 },
      answerLabel: { en: 'Marina Bay Sands', zh: '滨海湾金沙', es: 'Marina Bay Sands', my: 'မာရီနာဘေးဆန်းစ်' },
      view: { center: { lat: 1.3521, lng: 103.8198 }, zoom: 11 },
      fullRadiusKm: 0.3,
      falloffKm: 3,
    },
    {
      id: 'first-word',
      kind: 'choice',
      prompt: {
        en: 'Who said "I love you" first?',
        zh: '谁先说"我爱你"？',
        es: '¿Quién dijo «te quiero» primero?',
        my: 'ဘယ်သူက “ချစ်တယ်” လို့ အရင်ပြောခဲ့လဲ။',
      },
      timeLimitSec: 20,
      options: [
        { en: 'The groom', zh: '新郎', es: 'El novio', my: 'သတို့သား' },
        { en: 'The bride', zh: '新娘', es: 'La novia', my: 'သတို့သမီး' },
        { en: 'Both at once', zh: '同时说的', es: 'Los dos a la vez', my: 'နှစ်ယောက် တစ်ပြိုင်တည်း' },
        { en: 'Still waiting', zh: '还在等', es: 'Seguimos esperando', my: 'စောင့်နေတုန်းပဲ' },
      ],
      correctIndex: 1,
    },
    {
      id: 'dream-trip',
      kind: 'map',
      prompt: {
        en: 'Where is our dream holiday?',
        zh: '我们梦想中的旅行地是哪里？',
        es: '¿Cuál es el destino de nuestros sueños?',
        my: 'တို့နှစ်ယောက် အလည်သွားချင်ဆုံးနေရာက ဘယ်မှာလဲ။',
      },
      timeLimitSec: 45,
      answer: { lat: 48.8584, lng: 2.2945 },
      answerLabel: {
        en: 'Eiffel Tower, Paris',
        zh: '巴黎埃菲尔铁塔',
        es: 'Torre Eiffel, París',
        my: 'အီဖယ်မျှော်စင်၊ ပါရီ',
      },
      view: { center: { lat: 20, lng: 20 }, zoom: 2 },
      fullRadiusKm: 2,
      falloffKm: 400,
    },
    {
      id: 'first-trip',
      kind: 'map',
      prompt: {
        en: 'Our first trip together. Where is this?',
        zh: '我们第一次一起旅行。这是哪里？',
        es: 'Nuestro primer viaje juntos. ¿Dónde es?',
        my: 'နှစ်ယောက်အတူ ပထမဆုံးသွားခဲ့တဲ့ ခရီးပါ။ ဘယ်နေရာလဲ။',
      },
      timeLimitSec: 45,
      answer: { lat: 34.9671, lng: 135.7727 },
      answerLabel: {
        en: 'Fushimi Inari, Kyoto',
        zh: '京都伏见稻荷大社',
        es: 'Fushimi Inari, Kioto',
        my: 'ဖူရှီမီအိနာရီ၊ ကျိုတို',
      },
      view: { center: { lat: 20, lng: 110 }, zoom: 3 },
      fullRadiusKm: 5,
      falloffKm: 300,
    },
    {
      id: 'finale',
      kind: 'choice',
      prompt: {
        en: 'Double points! How many years have we been together?',
        zh: '双倍积分！我们在一起多少年了？',
        es: '¡Puntos dobles! ¿Cuántos años llevamos juntos?',
        my: 'အမှတ်နှစ်ဆ။ တို့နှစ်ယောက် တွဲလာတာ ဘယ်နှနှစ်ရှိပြီလဲ။',
      },
      timeLimitSec: 20,
      maxPoints: 2000,
      options: [
        { en: '3', zh: '3 年', es: '3 años', my: '၃ နှစ်' },
        { en: '5', zh: '5 年', es: '5 años', my: '၅ နှစ်' },
        { en: '7', zh: '7 年', es: '7 años', my: '၇ နှစ်' },
      ],
      correctIndex: 2,
    },
  ],
}

export const sampleQuiz = QuizSchema.parse(sample)
