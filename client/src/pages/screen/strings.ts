import type { Lang } from '../../../../shared/quiz'

// The big screen always shows both languages, so every string is rendered in en and zh together.

const en = {
  title: 'Wedding Quiz',
  scanToJoin: 'Scan to join',
  orVisit: 'or visit',
  roomCode: 'Room',
  guestsJoined: 'guests joined',
  waitingForGuests: 'Waiting for guests',
  howTo1: 'Scan the code with your phone camera',
  howTo2: 'Type your name and wait for the first question',
  howTo3: 'Be quick! On the map, the right area is enough',
  round: 'Round {n} of {total}',
  practiceRound: "Practice {n} of {total} · doesn't count",
  answered: 'answered',
  paused: 'Paused',
  pausedHint: 'The game will continue shortly',
  dropPin: 'Drop your pin on your phone',
  points: 'Worth {points} points',
  soundHint: 'Click anywhere to play sound',
  answer: 'Answer',
  closest: 'Top 3 this round',
  pins: '{n} pins',
  onePin: '1 pin',
  noPins: 'No pins this round',
  leaderboard: 'Leaderboard',
  afterRound: 'After round {n} of {total}',
  noScores: 'No scores yet',
  photoBreak: 'Photo break',
  pts: 'pts',
  podium: 'Our Winners',
  place1: '1st place',
  place2: '2nd place',
  place3: '3rd place',
  place4: '4th place',
  place5: '5th place',
  drumroll: 'And our top five are…',
  thankYou: 'Thank you for playing with us',
  connecting: 'Connecting',
  reconnecting: 'Reconnecting',
  noRoom: 'Could not find the game room',
  noRoomHint: 'Check the server, then reload this page',
  joinAt: 'Join at',
  nextIn: 'Next in',
  welcome: 'Welcome',
} as const

export type ScreenKey = keyof typeof en

const zh: Record<ScreenKey, string> = {
  title: '婚礼问答',
  scanToJoin: '扫码加入',
  orVisit: '或访问',
  roomCode: '房间',
  guestsJoined: '位宾客已加入',
  waitingForGuests: '等待宾客加入',
  howTo1: '用手机相机扫描二维码',
  howTo2: '输入名字，等待第一题',
  howTo3: '越快越好！地图上点对区域就行',
  round: '第 {n} 题，共 {total} 题',
  practiceRound: '练习 {n}/{total}（不计分）',
  answered: '已作答',
  paused: '已暂停',
  pausedHint: '游戏即将继续',
  dropPin: '请在手机上放置图钉',
  points: '本题 {points} 分',
  soundHint: '点击任意处播放声音',
  answer: '答案',
  closest: '本题前三',
  pins: '{n} 个图钉',
  onePin: '1 个图钉',
  noPins: '本轮没有图钉',
  leaderboard: '排行榜',
  afterRound: '第 {n} 题后，共 {total} 题',
  noScores: '暂无得分',
  photoBreak: '休息一下',
  pts: '分',
  podium: '获奖者',
  place1: '第一名',
  place2: '第二名',
  place3: '第三名',
  place4: '第四名',
  place5: '第五名',
  drumroll: '前五名是…',
  thankYou: '感谢大家一起玩',
  connecting: '连接中',
  reconnecting: '重新连接中',
  noRoom: '找不到游戏房间',
  noRoomHint: '请检查服务器，然后重新加载此页面',
  joinAt: '加入',
  nextIn: '下一题',
  welcome: '欢迎',
}

const strings: Record<Lang, Record<ScreenKey, string>> = { en, zh }

export function st(lang: Lang, key: ScreenKey, vars: Record<string, string | number> = {}): string {
  if (import.meta.env.MODE === 'pages') {
    if (key === 'scanToJoin') return lang === 'en' ? 'Try a separate demo' : '体验独立演示'
    if (key === 'howTo1')
      return lang === 'en' ? 'Choose Guest above to play in this tab' : '点击上方 Guest 在此页面体验'
    if (key === 'joinAt') return lang === 'en' ? 'Demo' : '演示'
  }
  return strings[lang][key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? `{${name}}`))
}
