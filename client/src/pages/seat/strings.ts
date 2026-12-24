import type { Lang } from '../../../../shared/quiz'

// Guest seat lookup. Each language includes every message.

const en = {
  pageTitle: 'Find your seat',
  lead:
    import.meta.env.MODE === 'pages'
      ? 'Try Alex Tan or 林小雨 to see their table on the floor plan.'
      : 'Type your name to see your table and where it is in the room.',
  nameLabel: 'Your name',
  namePlaceholder: 'e.g. Mei Lin or 王小明',
  find: 'Find',
  tooShort: 'Type at least 3 letters, or one Chinese character.',
  searching: 'Searching…',
  none: "We couldn't find that name. Try it as written on your invitation, or ask an usher.",
  tooMany: 'Lots of guests match. Please type more of your name.',
  notReady: 'The seating plan is not ready yet. Please check again closer to the day.',
  rateLimited: 'Too many searches just now. Please wait a minute and try again.',
  offline: "Couldn't connect. Check your Wi-Fi or data and try again.",
  isThisYou: 'Is this you?',
  seat: 'Seat {n}',
  noTableYet: 'Your table is still being arranged. Please ask an usher when you arrive.',
  roomTitle: 'Where {table} is',
  roomAlt: 'Floor plan of the room with {table} highlighted',
}

export type SeatKey = keyof typeof en

const zh: Record<SeatKey, string> = {
  pageTitle: '查找座位',
  lead:
    import.meta.env.MODE === 'pages'
      ? '输入 Alex Tan 或林小雨，查看座位和桌子的位置。'
      : '输入您的名字，查看您的桌号和桌子在场内的位置。',
  nameLabel: '您的名字',
  namePlaceholder: '例如 王小明 或 Mei Lin',
  find: '查找',
  tooShort: '请至少输入 3 个字母，或 1 个汉字。',
  searching: '查找中…',
  none: '找不到这个名字。请按请柬上的写法输入，或询问现场接待人员。',
  tooMany: '符合的宾客太多，请输入更完整的名字。',
  notReady: '座位安排尚未公布，请临近婚礼时再来查看。',
  rateLimited: '查找太频繁，请稍等一分钟再试。',
  offline: '无法连接，请检查网络后再试。',
  isThisYou: '是您吗？',
  seat: '{n} 号座位',
  noTableYet: '您的座位还在安排中，到场后请询问接待人员。',
  roomTitle: '{table}的位置',
  roomAlt: '场地平面图，已标出{table}',
}

const my: Record<SeatKey, string> = {
  pageTitle: 'သင့်ခုံ ရှာရန်',
  lead:
    import.meta.env.MODE === 'pages'
      ? 'မေသက်ကို ရှာပြီး စားပွဲနေရာကို ကြည့်ပါ။'
      : 'စားပွဲနံပါတ်နှင့် နေရာကို ကြည့်ရန် သင့်နာမည်ကို ရိုက်ပါ။',
  nameLabel: 'သင့်နာမည်',
  namePlaceholder: 'ဥပမာ မေသက်',
  find: 'ရှာမည်',
  tooShort: 'အနည်းဆုံး စာလုံး ၃ လုံး သို့မဟုတ် တရုတ်စာလုံး ၁ လုံး ရိုက်ပါ။',
  searching: 'ရှာနေသည်…',
  none: 'နာမည် မတွေ့ပါ။ ဖိတ်စာပါ နာမည်ဖြင့် ထပ်ရှာပါ သို့မဟုတ် ဧည့်ကြိုကို မေးပါ။',
  tooMany: 'နာမည်တူ များနေပါသည်။ နောက်ထပ် စာလုံးအနည်းငယ် ရိုက်ပါ။',
  notReady: 'ခုံနေရာ မသတ်မှတ်ရသေးပါ။ နောက်မှ ပြန်ကြည့်ပါ။',
  rateLimited: 'ရှာဖွေမှု များနေပါသည်။ ခဏစောင့်ပြီး ပြန်ရှာပါ။',
  offline: 'ချိတ်ဆက်မရပါ။ အင်တာနက်လိုင်းကို စစ်ပြီး ပြန်ရှာပါ။',
  isThisYou: 'သင့်နာမည်ကို ရွေးပါ',
  seat: 'ခုံ {n}',
  noTableYet: 'သင့်အတွက် စားပွဲ စီစဉ်နေဆဲပါ။ ရောက်သည့်အခါ ဧည့်ကြိုကို မေးပါ။',
  roomTitle: '{table} တည်နေရာ',
  roomAlt: '{table} ကို အရောင်ဖြင့် ပြထားသော ခန်းမမြေပုံ',
}

const es: Record<SeatKey, string> = {
  pageTitle: 'Busca tu asiento',
  lead:
    import.meta.env.MODE === 'pages'
      ? 'Prueba con Alex Tan para ver su mesa en el plano.'
      : 'Escribe tu nombre para ver tu mesa y su ubicación.',
  nameLabel: 'Tu nombre',
  namePlaceholder: 'Por ejemplo, Alex Tan',
  find: 'Buscar',
  tooShort: 'Escribe al menos tres letras o un carácter chino.',
  searching: 'Buscando…',
  none: 'No encontramos ese nombre. Escríbelo como aparece en la invitación o pide ayuda al personal.',
  tooMany: 'Hay muchas coincidencias. Escribe más letras de tu nombre.',
  notReady: 'El plano aún no está listo. Vuelve a consultar más adelante.',
  rateLimited: 'Demasiadas búsquedas. Espera un minuto y vuelve a intentarlo.',
  offline: 'No se pudo conectar. Revisa el wifi o tus datos y vuelve a intentarlo.',
  isThisYou: '¿Eres tú?',
  seat: 'Asiento {n}',
  noTableYet: 'Aún no tienes mesa asignada. Pregunta al personal cuando llegues.',
  roomTitle: 'Ubicación de {table}',
  roomAlt: 'Plano de la sala con {table} resaltada',
}

const strings: Record<Lang, Record<SeatKey, string>> = { en, zh, es, my }

export function st(lang: Lang, key: SeatKey, vars: Record<string, string | number> = {}): string {
  return strings[lang][key].replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole))
}
