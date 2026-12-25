// Plays one full game against a running server with many simulated guests, a big screen and a host.
// Usage: npx tsx scripts/loadtest.ts [baseUrl] [guests]
//   npx tsx scripts/loadtest.ts http://localhost:3001 100
// Reports how long guests wait for each new stage after the host acts, and fails on any answer leak.

import { io, type Socket } from 'socket.io-client'
import {
  breakFollows,
  PRIZE_PLACES,
  stageKey,
  type AdminSnapshot,
  type ClientToServerEvents,
  type PlayerSnapshot,
  type PublicQuestion,
  type ScreenSnapshot,
  type ServerToClientEvents,
} from '../shared/protocol'

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>

const baseUrl = process.argv[2] ?? 'http://localhost:3001'
const guestCount = Number(process.argv[3] ?? 100)
const password = process.env.ADMIN_PASSWORD ?? 'wedding'
const SECRET_FIELDS = ['"answer":', 'answerLabel', 'correctIndex']

function connect(): GameSocket {
  return io(baseUrl, { transports: ['websocket'], forceNew: true, ackTimeout: 10_000 })
}

function waitFor<T>(check: () => T | undefined, label: string, timeoutMs = 90_000): Promise<T> {
  const started = Date.now()
  return new Promise((resolve, reject) => {
    const tick = () => {
      const value = check()
      if (value !== undefined) return resolve(value)
      if (Date.now() - started > timeoutMs) return reject(new Error(`timed out waiting for ${label}`))
      setTimeout(tick, 50)
    }
    tick()
  })
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0
}

function randomAnswer(question: PublicQuestion) {
  return question.kind === 'map'
    ? {
        kind: 'map' as const,
        guess: {
          lat: question.view.center.lat + Math.random() - 0.5,
          lng: question.view.center.lng + Math.random() - 0.5,
        },
      }
    : { kind: 'choice' as const, choice: Math.floor(Math.random() * question.options.length) }
}

async function main() {
  const { roomCode } = (await (await fetch(`${baseUrl}/api/config`)).json()) as { roomCode: string }
  const leaks: string[] = []
  const lastStage = new Map<GameSocket, string>()
  const firstSeen = new Map<string, number[]>()

  const guests = Array.from({ length: guestCount }, connect)
  await Promise.all(
    guests.map(async (guest, i) => {
      guest.on('player:snapshot', (s: PlayerSnapshot) => {
        if (s.stage.name === 'question') {
          const question = JSON.stringify(s.stage.question)
          for (const field of SECRET_FIELDS) if (question.includes(field)) leaks.push(field)
        }
        const key = s.stage.name === 'kicked' ? 'kicked' : stageKey(s.stage)
        if (lastStage.get(guest) === key) return
        lastStage.set(guest, key)
        firstSeen.set(key, [...(firstSeen.get(key) ?? []), Date.now()])
      })
      const res = await guest.emitWithAck('player:join', {
        room: roomCode as never,
        name: `Guest ${i + 1}`,
        lang: i % 3 === 0 ? 'zh' : 'en',
      })
      if (!res.ok) throw new Error(`guest ${i + 1} could not join: ${res.error}`)
    }),
  )
  console.info(`${guestCount} guests joined room ${roomCode}`)

  let screen: ScreenSnapshot | undefined
  const screenSocket = connect()
  screenSocket.on('screen:snapshot', (s) => {
    screen = s
    if (s.stage.name === 'question') {
      const json = JSON.stringify(s)
      for (const field of SECRET_FIELDS) if (json.includes(field)) leaks.push(`screen ${field}`)
    }
  })
  await screenSocket.emitWithAck('screen:watch', { room: roomCode as never })

  let admin: AdminSnapshot | undefined
  const host = connect()
  host.on('admin:snapshot', (s) => (admin = s))
  const login = await host.emitWithAck('admin:auth', { password })
  if (!login.ok) throw new Error(`admin login failed: ${login.error}`)
  await host.emitWithAck('admin:watch', { token: login.token })
  await waitFor(() => admin, 'first admin snapshot')

  const actedAt = new Map<string, number>()
  async function hostDoes(command: Parameters<ClientToServerEvents['admin:command']>[0]['command'], expectKey: string) {
    actedAt.set(expectKey, Date.now())
    const res = await host.emitWithAck('admin:command', { token: login.ok ? login.token : (null as never), command })
    if (!res.ok) throw new Error(`host command ${command.type} failed: ${res.error}`)
  }

  await hostDoes({ type: 'start' }, 'question:0')
  const total = admin!.rounds.practice + admin!.rounds.scored
  for (let index = 0; index < total; index++) {
    await waitFor(
      () => (screen?.stage.name === 'question' && screen.stage.index === index ? screen : undefined),
      `question ${index}`,
    )
    const question = screen!.stage.name === 'question' ? screen!.stage.question : null
    if (!question) throw new Error('no question on screen')
    const outcomes = await Promise.all(
      guests.map(async (guest) => {
        await new Promise((r) => setTimeout(r, Math.random() * 3000))
        const answer = randomAnswer(question)
        guest.emit('player:draft', { questionId: question.id, answer })
        if (Math.random() < 0.1) return 'draft only'
        const res = await guest.emitWithAck('player:submit', { questionId: question.id, answer })
        return res.ok ? 'submitted' : `rejected: ${res.error}`
      }),
    )
    const submitted = outcomes.filter((o) => o === 'submitted').length
    const rejected = outcomes.filter((o) => o.startsWith('rejected'))
    if (rejected.length > 0) throw new Error(`round ${index}: ${rejected.length} submits rejected (${rejected[0]})`)
    await waitFor(
      () => (screen?.stage.name === 'question' && screen.stage.answered >= submitted ? screen : undefined),
      `round ${index}: screen to count ${submitted} answers (shows ${screen?.stage.name === 'question' ? screen.stage.answered : '?'})`,
    )
    await hostDoes({ type: 'next', from: `question:${index}` }, `reveal:${index}`)
    await waitFor(() => (screen?.stage.name === 'reveal' ? screen : undefined), `reveal ${index}`)
    // After the last question the answer leads straight to the podium.
    if (index + 1 === total) {
      await hostDoes({ type: 'next', from: `reveal:${index}` }, 'podium:0')
      break
    }
    await hostDoes({ type: 'next', from: `reveal:${index}` }, `leaderboard:${index}`)
    await waitFor(() => (screen?.stage.name === 'leaderboard' ? screen : undefined), `leaderboard ${index}`)
    let from = `leaderboard:${index}`
    if (breakFollows(index, admin!.rounds, admin!.auto.breakAfter)) {
      await hostDoes({ type: 'next', from }, `break:${index}`)
      await waitFor(() => (screen?.stage.name === 'break' ? screen : undefined), `break ${index}`)
      from = `break:${index}`
    }
    await hostDoes({ type: 'next', from }, `question:${index + 1}`)
  }
  for (let revealed = 0; revealed <= PRIZE_PLACES; revealed++) {
    const key = `podium:${revealed}`
    if (revealed > 0) await hostDoes({ type: 'next', from: `podium:${revealed - 1}` }, key)
    const stage = await waitFor(
      () => (screen?.stage.name === 'podium' && screen.stage.revealed === revealed ? screen.stage : undefined),
      key,
    )
    if (stage.top.some((row) => row.rank <= PRIZE_PLACES - revealed)) throw new Error(`Early winner at ${key}`)
    await waitFor(() => ((firstSeen.get(key)?.length ?? 0) >= guestCount ? true : undefined), `all guests at ${key}`)
  }

  console.info('\nStage reached by guests after the host acted (ms):')
  for (const [key, at] of actedAt) {
    const seen = (firstSeen.get(key) ?? []).map((t) => t - at)
    console.info(
      `  ${key.padEnd(16)} guests ${String(seen.length).padStart(4)}  p50 ${String(percentile(seen, 50)).padStart(5)}  p95 ${String(percentile(seen, 95)).padStart(5)}  max ${String(Math.max(...seen)).padStart(5)}`,
    )
  }
  const podium = screen!.stage.name === 'podium' ? screen!.stage.top.map((r) => `${r.rank}. ${r.name} ${r.score}`) : []
  console.info(`\nPodium: ${podium.join(' | ')}`)
  console.info(
    leaks.length === 0
      ? 'No answer leaked before reveal.'
      : `ANSWER LEAKS: ${leaks.length} (${[...new Set(leaks)].join(', ')})`,
  )

  for (const s of [...guests, screenSocket, host]) s.close()
  process.exit(leaks.length === 0 ? 0 : 1)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
