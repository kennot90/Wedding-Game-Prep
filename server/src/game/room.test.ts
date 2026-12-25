import { describe, expect, it } from 'vitest'
import {
  JoinRequestSchema,
  PlayerIdSchema,
  PlayerTokenSchema,
  PRIZE_PLACES,
  RoomCodeSchema,
  stageKey,
  type Answer,
} from '../../../shared/protocol'
import { sampleQuiz } from '../sampleQuiz'
import { ALL_IN_BEAT_MS, answer, earlyRevealAt, everyoneAnswered, revealAt, timeout, trackAllIn } from './answers'
import { RoomSchema, score, shownScreen, standings, type Change, type Room } from './model'
import { command, createRoom, disconnect, join, leave } from './room'
import { playerSnapshot, snapshotsFor } from './snapshots'

const next = (room: Room, now: number) => command(room, { type: 'next', from: stageKey(room.phase) }, now)

// The timing tests below predate practice rounds, so they play the scored rounds only.
const sampleScored = { ...sampleQuiz, questions: sampleQuiz.questions.filter((q) => !q.practice) }

const code = RoomCodeSchema.parse('1234')
function changed(result: Change) {
  if (!result.ok) throw new Error(result.error)
  return result.room
}

function guest(room: Room, n = 1, now = 0) {
  return changed(
    join(
      room,
      JoinRequestSchema.parse({ room: code, name: 'Guest', lang: 'en' }),
      {
        id: PlayerIdSchema.parse(`player-${n}`),
        token: PlayerTokenSchema.parse(`token-${n}`.padEnd(20, 'x')),
        socketId: `socket-${n}`,
      },
      now,
    ),
  )
}

function started() {
  return changed(command(guest(createRoom(code, sampleScored)), { type: 'start' }, 1000))
}

function correct(room: Room): Answer {
  if (!('index' in room.phase)) throw new Error('No question')
  const q = room.quiz.questions[room.phase.index]
  return q.kind === 'map' ? { kind: 'map', guess: q.answer } : { kind: 'choice', choice: q.correctIndex }
}

function send(room: Room, now: number, submit = false) {
  if (!('index' in room.phase)) throw new Error('No question')
  return answer(
    room,
    room.players[0].id,
    { questionId: room.quiz.questions[room.phase.index].id, answer: correct(room) },
    submit,
    now,
  )
}

export function expectNoSecrets(
  snapshot: ReturnType<typeof playerSnapshot> | ReturnType<typeof snapshotsFor>['screen'],
) {
  if (snapshot.stage.name !== 'question') return
  const raw = JSON.stringify(snapshot)
  expect(raw).not.toContain('"answerLabel"')
  expect(raw).not.toContain('"correctIndex"')
  // The protocol explicitly includes the guest's own mine.answer and a screen answered count.
  expect(JSON.stringify(snapshot.stage.question)).not.toMatch(/"(?:answer|answerLabel|correctIndex)"/)
}

describe('wedding room', () => {
  it('joins with unique names and reconnects the same identity and draft', () => {
    let room = guest(started(), 2)
    expect(room.players.map((p) => p.name)).toEqual(['Guest', 'Guest (2)'])
    room = changed(send(room, 2000))
    const first = room.players[0]
    room = changed(
      join(
        room,
        JoinRequestSchema.parse({ room: code, name: 'Ignored', lang: 'zh', token: first.token }),
        { id: PlayerIdSchema.parse('unused'), token: first.token, socketId: 'replacement' },
        3000,
      ),
    )
    expect(room.players).toHaveLength(2)
    expect(room.players[0]).toMatchObject({
      id: first.id,
      lang: 'zh',
      name: 'Guest',
      entries: first.entries,
      presence: { socketId: 'replacement' },
    })
    expect(disconnect(room, 'socket-1').players[0].presence.kind).toBe('online')
  })
  it('lets late arrivals answer with the existing deadline', () => {
    const room = guest(started(), 2, 40_000)
    expect(room.phase).toMatchObject({ timer: { deadline: 46_000 } })
    expect(
      answer(
        room,
        room.players[1].id,
        { questionId: sampleScored.questions[0].id, answer: correct(room) },
        true,
        41_000,
      ).ok,
    ).toBe(true)
  })
  it('scores unconfirmed drafts at timeout and is idempotent', () => {
    const room = changed(send(started(), 2000))
    expect(timeout(room, 46_999).phase.name).toBe('question')
    const ended = timeout(room, 47_000)
    expect(ended.phase.name).toBe('reveal')
    expect(Object.values(ended.players[0].results)[0]).toMatchObject({ points: 500, answerMs: 45_000 })
    expect(timeout(ended, 50_000)).toBe(ended)
  })
  it('accepts a confirm up to one second after the deadline and reveals only after that', () => {
    const late = changed(send(started(), 47_000, true))
    expect(late.players[0].entries[sampleScored.questions[0].id]).toMatchObject({
      receivedAt: 47_000,
      elapsedMs: 46_000,
    })
    const revealed = timeout(late, 47_000)
    expect(revealed.phase.name).toBe('reveal')
    expect(revealed.players[0].results[sampleScored.questions[0].id].answerMs).toBe(45_000)
    expect(send(started(), 47_001, true).ok).toBe(false)
    expect(send(timeout(started(), 47_000), 47_000, true).ok).toBe(false)
  })
  it('ignores invalid drafts and rejects replacement of a locked answer', () => {
    const room = started()
    expect(answer(room, room.players[0].id, { questionId: 'wrong', answer: correct(room) }, false, 2000).ok).toBe(false)
    expect(
      answer(
        room,
        room.players[0].id,
        { questionId: sampleScored.questions[0].id, answer: { kind: 'choice', choice: 0 } },
        false,
        2000,
      ).ok,
    ).toBe(false)
    expect(send(changed(send(room, 2000, true)), 3000).ok).toBe(false)
    expect(send(timeout(room, 46_000), 46_001).ok).toBe(false)
  })
  it('preserves remaining time across pause and excludes it from answer time', () => {
    let room = changed(command(started(), { type: 'pause' }, 11_000))
    expect(room.phase).toMatchObject({ timer: { kind: 'paused', remainingMs: 35_000 } })
    expect(timeout(room, 100_000)).toBe(room)
    expect(send(room, 100_000, true).ok).toBe(false)
    room = changed(command(room, { type: 'resume' }, 101_000))
    expect(room.phase).toMatchObject({ timer: { deadline: 136_000 } })
    room = changed(next(changed(send(room, 106_000, true)), 107_000))
    expect(Object.values(room.players[0].results)[0].answerMs).toBe(15_000)
  })
  it('redo removes only the current round answers and points', () => {
    let room = timeout(changed(send(started(), 2000)), 47_000)
    room = changed(next(room, 47_500))
    room = changed(next(room, 48_000))
    room = timeout(changed(send(room, 49_000)), 69_000)
    expect(score(room, room.players[0])).toBe(1000)
    room = changed(command(room, { type: 'redo' }, 69_000))
    expect(score(room, room.players[0])).toBe(500)
    expect(room.players[0].entries[sampleScored.questions[1].id]).toBeUndefined()
    expect(room.phase).toMatchObject({ name: 'question', index: 1, timer: { deadline: 89_000 } })
  })
  it('kicks permanently for this game, ends, reveals every prize place and resets', () => {
    let room = started()
    const p = room.players[0]
    room = changed(command(room, { type: 'kick', playerId: p.id }, 2000))
    expect(
      join(
        room,
        JoinRequestSchema.parse({ room: code, name: p.name, lang: p.lang, token: p.token }),
        { id: p.id, token: p.token, socketId: 'new' },
        3000,
      ),
    ).toEqual({ ok: false, error: 'kicked' })
    expect(playerSnapshot(room, room.players[0], 3000).stage.name).toBe('kicked')
    room = changed(command(room, { type: 'end' }, 4000))
    for (let i = 1; i <= PRIZE_PLACES; i++) {
      room = changed(next(room, 4000 + i))
      expect(room.phase).toMatchObject({ revealed: i })
    }
    expect(next(room, 5000).ok).toBe(false)
    room = changed(command(room, { type: 'reset' }, 6000))
    expect(room.phase.name).toBe('lobby')
    expect(room.players).toEqual([])
  })
  it('ending the game mid-question still scores that question', () => {
    const room = changed(command(changed(send(started(), 2000, true)), { type: 'end' }, 3000))
    expect(room.phase.name).toBe('podium')
    expect(score(room, room.players[0])).toBeGreaterThan(0)
  })
  it('ranks by points, then total answer time including missed rounds, then join order', () => {
    let room = guest(guest(started(), 2, 100), 3, 200)
    const q = sampleScored.questions[0]
    room = {
      ...room,
      players: room.players.map((p, i) => ({
        ...p,
        results:
          i === 2
            ? {}
            : { [q.id]: { kind: 'map', guess: null, distanceKm: null, points: 0, answerMs: i === 0 ? 2000 : 1000 } },
      })),
    }
    expect(standings(room).rows.map((r) => r.playerId)).toEqual([
      room.players[1].id,
      room.players[0].id,
      room.players[2].id,
    ])
    // The host's player list must name the same winner as the big screen when points tie.
    const roster = snapshotsFor(room, 'https://wedding.test', 0).admin.roster
    expect(roster.map((r) => [r.rank, r.id])).toEqual(standings(room).rows.map((r) => [r.rank, r.playerId]))
    room = { ...room, players: room.players.map((p) => ({ ...p, results: {} })) }
    expect(standings(room).rows.map((r) => r.playerId)).toEqual(room.players.map((p) => p.id))
  })
  it('sends each prize place to phones and the projector only when announced, from 5th to 1st', () => {
    const names = ['Ann', 'Ben', 'Cai', 'Dev', 'Eve', 'Fay', 'Gus']
    let room = createRoom(code, sampleScored)
    names.forEach((name, i) => {
      room = changed(
        join(
          room,
          JoinRequestSchema.parse({ room: code, name, lang: 'en' }),
          {
            id: PlayerIdSchema.parse(`player-${i}`),
            token: PlayerTokenSchema.parse(`token-${i}`.padEnd(20, 'x')),
            socketId: `socket-${i}`,
          },
          i,
        ),
      )
    })
    room = changed(command(room, { type: 'start' }, 1000))
    const q = sampleScored.questions[0]
    // Ann scores most, Gus least, so the places run in name order.
    room = {
      ...room,
      players: room.players.map((p, i) => ({
        ...p,
        results: { [q.id]: { kind: 'map', guess: null, distanceKm: null, points: 700 - i * 100, answerMs: 1000 } },
      })),
    }
    room = changed(command(room, { type: 'end' }, 2000))
    const placeName = (rank: number) => names[rank - 1]
    for (let revealed = 0; revealed <= PRIZE_PLACES; revealed++) {
      expect(room.phase).toMatchObject({ name: 'podium', revealed })
      const out = [1, 2, 3, 4, 5].filter((rank) => rank > PRIZE_PLACES - revealed)
      const snapshots = snapshotsFor(room, 'https://wedding.test', 0)
      expect(snapshots.screen.stage).toEqual({
        name: 'podium',
        revealed,
        top: out.map((rank) => expect.objectContaining({ rank, name: placeName(rank) })),
      })
      const projector = JSON.stringify(snapshots.screen)
      for (const name of names) {
        if (!out.some((rank) => placeName(rank) === name)) expect(projector).not.toContain(name)
      }
      expect(snapshots.admin.roster.map((p) => p.name)).toEqual(names)
      for (const player of room.players) {
        const snap = snapshots.player(player)
        expect(snap.stage).toEqual(snapshots.screen.stage)
        // Gaps would hint at who is close to the top.
        expect(snap.me).toMatchObject({ gapAbove: null, gapBelow: null })
      }
      if (revealed < PRIZE_PLACES) room = changed(next(room, 3000 + revealed))
    }
    expect(next(room, 9000)).toEqual({ ok: false, error: 'invalid-phase' })
  })

  it('never serializes secret question fields for any question or player', () => {
    let room = guest(started(), 2)
    for (const _q of sampleScored.questions) {
      room = changed(send(room, 2000))
      for (const player of room.players) expectNoSecrets(playerSnapshot(room, player, 2000))
      expectNoSecrets(snapshotsFor(room, 'https://wedding.test', 2000).screen)
      room = changed(next(room, 2000))
      // Through the reveal, the leaderboard and any photo break, to the next question or the podium.
      do {
        for (const player of room.players) expectNoSecrets(playerSnapshot(room, player, 2000))
        expectNoSecrets(snapshotsFor(room, 'https://wedding.test', 2000).screen)
        room = changed(next(room, 2000))
      } while (room.phase.name !== 'question' && room.phase.name !== 'podium')
    }
    expect(room.phase.name).toBe('podium')
  })
  it('rejects host commands outside their phases without mutating the room', () => {
    const room = createRoom(code, sampleScored)
    expect(command(room, { type: 'next', from: 'lobby:' }, 0).ok).toBe(false)
    for (const type of ['pause', 'resume', 'redo'] as const) expect(command(room, { type }, 0).ok).toBe(false)
    expect(room.phase.name).toBe('lobby')
    expect(command(started(), { type: 'start' }, 0).ok).toBe(false)
  })
})

describe('stale host taps', () => {
  it('rejects a next sent from a stage the game has already left', () => {
    const room = changed(command(createRoom(RoomCodeSchema.parse('1234'), sampleScored), { type: 'start' }, 0))
    const revealed = timeout(room, 46_000)
    expect(command(revealed, { type: 'next', from: 'question:0' }, 46_100)).toEqual({ ok: false, error: 'stale' })
    expect(command(revealed, { type: 'next', from: 'reveal:0' }, 46_100).ok).toBe(true)
  })
})

// sampleQuiz opens with one 30 s practice map round, then the scored rounds (45 s map, 20 s choice, …).
describe('practice rounds and movement', () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
  function lobbyWith(n: number) {
    return ids(n).reduce((room, i) => guest(room, i, i), createRoom(code, sampleQuiz))
  }
  function wrong(room: Room): Answer {
    if (!('index' in room.phase)) throw new Error('No question')
    const q = room.quiz.questions[room.phase.index]
    return q.kind === 'map'
      ? { kind: 'map', guess: { lat: -60, lng: -130 } }
      : { kind: 'choice', choice: (q.correctIndex + 1) % q.options.length }
  }
  /** Each guest in order submits right, wrong or nothing at `now + 1000 × (i + 1)`; then the host ends the question. */
  function round(room: Room, now: number, picks: ('right' | 'wrong' | null)[]) {
    if (room.phase.name !== 'question') throw new Error('Not a question')
    const id = room.quiz.questions[room.phase.index].id
    picks.forEach((pick, i) => {
      if (!pick) return
      const a = pick === 'right' ? correct(room) : wrong(room)
      room = changed(answer(room, room.players[i].id, { questionId: id, answer: a }, true, now + 1000 * (i + 1)))
    })
    return changed(next(room, now + 10_000))
  }
  const board = (room: Room) => changed(next(room, 0))
  const nextQuestion = (room: Room, now: number) => changed(next(room, now))
  const meOf = (room: Room, i: number) => playerSnapshot(room, room.players[i], 0).me

  it('stores practice points for the phone but leaves them out of score, rank and tie-break', () => {
    // Guest 2 answers the practice faster; if practice time counted, guest 2 would win the 0-0 tie below.
    let room = changed(command(lobbyWith(2), { type: 'start' }, 0))
    room = round(room, 0, ['right', 'right'])
    const practiceId = sampleQuiz.questions[0].id
    expect(room.players.map((p) => p.results[practiceId].points)).toEqual([expect.any(Number), expect.any(Number)])
    expect(room.players[0].results[practiceId].points).toBeGreaterThan(0)
    expect(room.players.map((p) => score(room, p))).toEqual([0, 0])
    expect(meOf(room, 0)).toMatchObject({
      score: 0,
      rank: null,
      prevRank: null,
      lastPoints: room.players[0].results[practiceId].points,
      gapAbove: null,
      gapBelow: null,
    })
    room = board(room)
    expect(standings(room).rows.map((r) => [r.score, r.prevRank, r.gained])).toEqual([
      [0, null, 0],
      [0, null, 0],
    ])
    expect(playerSnapshot(room, room.players[0], 0).rounds).toEqual({ practice: 1, scored: 5 })
    expect(snapshotsFor(room, 'https://wedding.test', 0).screen.rounds).toEqual({ practice: 1, scored: 5 })
    // First scored round: nobody answers, so both tie on 0 points and full time; join order decides.
    room = round(nextQuestion(room, 20_000), 20_000, [null, null])
    expect(standings(room).rows.map((r) => r.playerId)).toEqual([room.players[0].id, room.players[1].id])
    expect(meOf(room, 1)).toMatchObject({ rank: 2, prevRank: null, lastPoints: 0, gapAbove: 0, gapBelow: null })
  })

  it('ranks movement against the previous scored board and keeps it until the next scored reveal', () => {
    let room = changed(command(lobbyWith(3), { type: 'start' }, 0))
    room = nextQuestion(board(round(room, 0, ['wrong', 'wrong', 'right'])), 20_000)
    // Scored round 1: only guest 2 is right; guests 1 and 3 tie on 0 and guest 1 answered sooner.
    room = board(round(room, 20_000, ['wrong', 'right', 'wrong']))
    const first = standings(room).rows
    expect(first.map((r) => r.playerId)).toEqual(['player-2', 'player-1', 'player-3'])
    expect(first.map((r) => r.prevRank)).toEqual([null, null, null])
    expect(first.map((r) => r.gained)).toEqual(first.map((r) => r.score))
    // Scored round 2: only guest 3 is right, so guest 3 climbs past guest 1.
    room = round(nextQuestion(room, 40_000), 40_000, ['wrong', null, 'right'])
    const second = standings(room).rows
    const choiceId = sampleQuiz.questions[2].id
    expect(second.map((r) => [r.playerId, r.prevRank])).toEqual([
      ['player-2', 1],
      ['player-3', 3],
      ['player-1', 2],
    ])
    for (const row of second)
      expect(row.gained).toBe(room.players.find((p) => p.id === row.playerId)?.results[choiceId].points)
    expect(second[1].gained).toBeGreaterThan(0)
    expect(meOf(room, 2)).toMatchObject({
      rank: 2,
      prevRank: 3,
      gapAbove: second[0].score - second[1].score,
      gapBelow: second[1].score - second[2].score,
    })
    expect(meOf(room, 1)).toMatchObject({ rank: 1, gapAbove: null, gapBelow: second[0].score - second[1].score })
    expect(meOf(room, 0)).toMatchObject({ rank: 3, prevRank: 2, gapBelow: null })
    // While round 3 runs, the latest revealed scored round is still round 2.
    room = nextQuestion(board(room), 60_000)
    expect(standings(room).rows.map((r) => [r.prevRank, r.gained])).toEqual(second.map((r) => [r.prevRank, r.gained]))
    expect(meOf(room, 1).lastPoints).toBe(room.players[1].results[choiceId].points)
    // The podium hides the gaps so no phone can work out the winner early.
    room = changed(command(room, { type: 'end' }, 61_000))
    expect(meOf(room, 1)).toMatchObject({ gapAbove: null, gapBelow: null })
    expect(meOf(room, 1).rank).not.toBeNull()
  })

  it('keeps personal movement and gaps aligned with the host and projector across broadcasts', () => {
    let room = changed(command(lobbyWith(100), { type: 'start' }, 0))
    room = nextQuestion(board(round(room, 0, [])), 20_000)
    room = board(round(room, 20_000, ['wrong', 'right', 'wrong']))
    const first = snapshotsFor(room, 'https://wedding.test', 30_000)
    room = board(round(nextQuestion(room, 40_000), 40_000, ['wrong', null, 'right']))
    const second = snapshotsFor(room, 'https://wedding.test', 50_000)
    if (second.screen.stage.name !== 'leaderboard') throw new Error('Expected leaderboard')
    const rows = second.screen.stage.rows
    expect(rows).toHaveLength(100)
    const previous = new Map(first.admin.roster.map((p) => [p.id, p.rank]))
    for (const guest of room.players) {
      const { me } = second.player(guest)
      const index = rows.findIndex((row) => row.playerId === guest.id)
      const row = rows[index]
      expect(me).toMatchObject({
        id: guest.id,
        score: row.score,
        rank: index + 1,
        prevRank: previous.get(guest.id),
        lastPoints: row.gained,
        gapAbove: index ? rows[index - 1].score - row.score : null,
        gapBelow: index + 1 < rows.length ? row.score - rows[index + 1].score : null,
      })
      expect(second.admin.roster[index]).toMatchObject({ id: guest.id, rank: me.rank, score: me.score })
    }
    expect(rows.some((r) => r.prevRank !== null && r.rank < r.prevRank)).toBe(true)
    expect(rows.some((r) => r.prevRank !== null && r.rank > r.prevRank)).toBe(true)
  })

  it('redo in practice or in the first scored round clears only that round, and the rank waits for a scored one', () => {
    let room = round(changed(command(lobbyWith(2), { type: 'start' }, 0)), 0, ['right', null])
    room = changed(command(room, { type: 'redo' }, 11_000))
    expect(room.phase).toMatchObject({ name: 'question', index: 0, timer: { deadline: 41_000 } })
    expect(room.players.every((p) => Object.keys(p.results).length === 0)).toBe(true)
    expect(meOf(room, 0)).toMatchObject({ rank: null, lastPoints: null })
    room = round(nextQuestion(board(round(room, 12_000, ['right', 'right'])), 30_000), 30_000, ['right', null])
    expect(meOf(room, 0).rank).toBe(1)
    room = changed(command(room, { type: 'redo' }, 41_000))
    expect(meOf(room, 0)).toMatchObject({ rank: null, prevRank: null, score: 0 })
    // The practice result is still the latest revealed round.
    expect(meOf(room, 0).lastPoints).toBe(room.players[0].results[sampleQuiz.questions[0].id].points)
  })

  it('refuses to end the game during practice, and ends normally once a scored round has begun', () => {
    let room = changed(command(lobbyWith(1), { type: 'start' }, 0))
    expect(command(room, { type: 'end' }, 1000)).toEqual({ ok: false, error: 'in-practice' })
    room = round(room, 0, ['right'])
    expect(command(room, { type: 'end' }, 11_000)).toEqual({ ok: false, error: 'in-practice' })
    room = board(room)
    expect(command(room, { type: 'end' }, 11_000)).toEqual({ ok: false, error: 'in-practice' })
    room = changed(send(nextQuestion(room, 12_000), 13_000, true))
    room = changed(command(room, { type: 'end' }, 14_000))
    expect(room.phase).toMatchObject({ name: 'podium', index: 1 })
    expect(score(room, room.players[0])).toBeGreaterThan(0)
    expect(standings(room).rows[0]).toMatchObject({ prevRank: null, gained: score(room, room.players[0]) })
  })
})

describe('ending a round once everyone has answered', () => {
  function threeIn() {
    const room = [1, 2, 3].reduce((r, i) => guest(r, i, i), createRoom(code, sampleScored))
    return changed(command(room, { type: 'start' }, 0))
  }
  // As the server applies every change: the change, then trackAllIn at the same moment.
  const lock = (room: Room, i: number, now: number) =>
    trackAllIn(
      changed(answer(room, room.players[i].id, { questionId: 'first-meet', answer: correct(room) }, true, now)),
      now,
    )

  it('waits for every online guest, then reveals a beat after the last lock', () => {
    let room = lock(lock(threeIn(), 0, 2000), 1, 3000)
    expect(everyoneAnswered(room)).toBe(false)
    expect(earlyRevealAt(room)).toBeNull()
    expect(revealAt(room)).toBe(46_000)
    room = lock(room, 2, 5000)
    expect(everyoneAnswered(room)).toBe(true)
    expect(earlyRevealAt(room)).toBe(5000 + ALL_IN_BEAT_MS)
    // A later unrelated change (a language switch, a screen joining) does not restart the beat.
    expect(trackAllIn(room, 6000)).toBe(room)
    expect(timeout(room, 6499).phase.name).toBe('question')
    expect(timeout(room, 6500).phase.name).toBe('reveal')
  })

  it('ignores a draft, and stops waiting for a guest who goes offline, is kicked or leaves unanswered', () => {
    const room = lock(lock(threeIn(), 0, 2000), 1, 3000)
    const drafted = trackAllIn(
      changed(answer(room, room.players[2].id, { questionId: 'first-meet', answer: correct(room) }, false, 4000)),
      4000,
    )
    expect(earlyRevealAt(drafted)).toBeNull()
    // The beat starts when the last unanswered guest drops off, not at the last lock.
    expect(earlyRevealAt(trackAllIn(disconnect(room, 'socket-3'), 20_000))).toBe(21_500)
    const kicked = changed(command(room, { type: 'kick', playerId: room.players[2].id }, 20_000))
    expect(earlyRevealAt(trackAllIn(kicked, 20_000))).toBe(21_500)
    expect(earlyRevealAt(trackAllIn(changed(leave(room, 'socket-3')), 20_000))).toBe(21_500)
    expect(timeout(trackAllIn(disconnect(room, 'socket-3'), 20_000), 21_500).phase.name).toBe('reveal')
  })

  it('keeps the round open for a guest who refreshes within the beat', () => {
    const room = lock(lock(threeIn(), 0, 2000), 1, 3000)
    const dropped = trackAllIn(disconnect(room, 'socket-3'), 20_000)
    const back = changed(
      join(
        dropped,
        JoinRequestSchema.parse({ room: code, name: 'Guest', lang: 'en', token: room.players[2].token }),
        { id: room.players[2].id, token: room.players[2].token, socketId: 'socket-3b' },
        21_000,
      ),
    )
    const tracked = trackAllIn(back, 21_000)
    expect(earlyRevealAt(tracked)).toBeNull()
    expect(timeout(tracked, 21_500).phase.name).toBe('question')
  })

  it('never ends early with nobody online, while paused, or later than the deadline', () => {
    const all = lock(lock(lock(threeIn(), 0, 1000), 1, 1000), 2, 1000)
    expect(everyoneAnswered(['socket-1', 'socket-2', 'socket-3'].reduce(disconnect, all))).toBe(false)
    const paused = trackAllIn(changed(command(all, { type: 'pause' }, 1200)), 1200)
    expect(earlyRevealAt(paused)).toBeNull()
    expect(revealAt(paused)).toBeNull()
    // Resuming starts a fresh beat.
    expect(earlyRevealAt(trackAllIn(changed(command(paused, { type: 'resume' }, 9000)), 9000))).toBe(10_500)
    const late = lock(lock(lock(threeIn(), 0, 1000), 1, 1000), 2, 45_800)
    expect(earlyRevealAt(late)).toBe(46_000)
  })
})

describe('joining after a reset, and leaving', () => {
  const request = (token?: string, name = 'Guest') =>
    JoinRequestSchema.parse({ room: code, name, lang: 'en', ...(token ? { token } : {}) })
  const identity = (n: number) => ({
    id: PlayerIdSchema.parse(`new-${n}`),
    token: PlayerTokenSchema.parse(`new-token-${n}`.padEnd(20, 'x')),
    socketId: `new-socket-${n}`,
  })

  it('answers new-game to a token the room does not know, and joins a guest without one', () => {
    const before = started()
    const reset = changed(command(before, { type: 'reset' }, 2000))
    expect(join(reset, request(before.players[0].token), identity(1), 3000)).toEqual({ ok: false, error: 'new-game' })
    expect(changed(join(reset, request(), identity(1), 3000)).players).toHaveLength(1)
  })

  it('in the lobby removes the guest so the name is free again', () => {
    let room = guest(guest(createRoom(code, sampleQuiz), 1), 2)
    expect(room.players.map((p) => p.name)).toEqual(['Guest', 'Guest (2)'])
    room = changed(leave(room, 'socket-1'))
    expect(room.players.map((p) => p.id)).toEqual(['player-2'])
    expect(join(room, request('token-1'.padEnd(20, 'x')), identity(1), 10).ok).toBe(false)
    room = changed(join(room, request(), identity(1), 10))
    expect(room.players.map((p) => p.name)).toEqual(['Guest (2)', 'Guest'])
    expect(new Set(room.players.map((p) => p.order)).size).toBe(2)
    expect(leave(room, 'nobody')).toEqual({ ok: false, error: 'not-joined' })
  })

  it('mid-game drops the guest off the board and counts, keeps their old token out, and frees the name', () => {
    let room = guest(started(), 2)
    const leaver = room.players[0]
    room = changed(leave(room, 'socket-1'))
    expect(room.players[0].presence).toEqual({ kind: 'left' })
    expect(standings(room).rows.map((r) => r.playerId)).toEqual(['player-2'])
    expect(snapshotsFor(room, 'https://wedding.test', 0).screen).toMatchObject({ players: 1, connected: 1 })
    expect(snapshotsFor(room, 'https://wedding.test', 0).admin.roster.map((r) => r.id)).toEqual(['player-2'])
    expect(send(room, 2000, true)).toEqual({ ok: false, error: 'not-joined' })
    expect(command(room, { type: 'kick', playerId: leaver.id }, 0)).toEqual({ ok: false, error: 'player-not-found' })
    expect(join(room, request(leaver.token), identity(1), 3000)).toEqual({ ok: false, error: 'new-game' })
    room = changed(join(room, request(), identity(1), 3000))
    expect(room.players.map((p) => p.name)).toEqual(['Guest', 'Guest (2)', 'Guest'])
    const revealed = changed(next(room, 4000))
    expect(revealed.players[0].results).toEqual({})
    expect(Object.keys(revealed.players[2].results)).toEqual(['first-meet'])
  })
})

describe('big screen welcome card', () => {
  const show = (room: Room, type: 'show-welcome' | 'show-game') => command(room, { type }, 0)
  const screenOf = (room: Room) => snapshotsFor(room, 'https://wedding.test', 0).screen.screen
  /** Ended with every podium place shown. */
  function finished() {
    let room = changed(command(changed(send(started(), 2000, true)), { type: 'end' }, 3000))
    for (let i = 1; i <= PRIZE_PLACES; i++) room = changed(next(room, 4000 + i))
    return room
  }

  it('starts on the welcome card, switches both ways in the lobby, and tells the screen and the host', () => {
    const room = guest(createRoom(code, sampleScored))
    expect(screenOf(room)).toBe('welcome')
    const lobby = changed(show(room, 'show-game'))
    expect(snapshotsFor(lobby, 'https://wedding.test', 0).screen).toMatchObject({
      screen: 'game',
      stage: { name: 'lobby' },
    })
    expect(snapshotsFor(changed(show(lobby, 'show-welcome')), 'https://wedding.test', 0).admin.screen).toBe('welcome')
  })

  it('start switches to the game, and the welcome card is refused while a game runs', () => {
    let room = started()
    expect(room.screen).toBe('game')
    expect(show(room, 'show-welcome')).toEqual({ ok: false, error: 'invalid-phase' })
    room = changed(next(room, 2000))
    expect(show(room, 'show-welcome')).toEqual({ ok: false, error: 'invalid-phase' })
    expect(changed(show(room, 'show-game'))).toEqual(room)
  })

  it('after the podium the host may bring the welcome card back, but not mid-podium', () => {
    let room = changed(command(changed(send(started(), 2000, true)), { type: 'end' }, 3000))
    for (let i = 0; i < PRIZE_PLACES; i++) {
      expect(show(room, 'show-welcome').ok).toBe(false)
      room = changed(next(room, 3100 + i))
    }
    expect(show(room, 'show-welcome').ok).toBe(true)
    room = changed(command(changed(send(started(), 2000, true)), { type: 'end' }, 3000))
    room = finished()
    expect(screenOf(room)).toBe('game')
    room = changed(show(room, 'show-welcome'))
    expect(room.phase).toMatchObject({ name: 'podium', revealed: PRIZE_PLACES })
    expect(screenOf(room)).toBe('welcome')
    expect(screenOf(changed(show(room, 'show-game')))).toBe('game')
  })

  it('reset returns to the welcome card', () => {
    expect(changed(command(finished(), { type: 'reset' }, 9000)).screen).toBe('welcome')
  })

  it('ending straight from a welcome lobby shows the podium, never the welcome card', () => {
    let room = changed(command(guest(createRoom(code, sampleScored)), { type: 'end' }, 0))
    for (let i = 1; i <= PRIZE_PLACES; i++) room = changed(next(room, i))
    expect(room.phase).toMatchObject({ name: 'podium', revealed: PRIZE_PLACES })
    expect(screenOf(room)).toBe('game')
  })

  it('a save from before the welcome card loads on welcome in the lobby but keeps a running game on screen', () => {
    const legacy = (room: Room) => {
      const { screen: _screen, ...rest } = room
      return RoomSchema.parse(JSON.parse(JSON.stringify(rest)))
    }
    expect(legacy(createRoom(code, sampleScored)).screen).toBe('welcome')
    const room = legacy(changed(command(started(), { type: 'end' }, 3000)))
    expect(shownScreen(room)).toBe('game')
    let podium = room
    for (let i = 1; i <= PRIZE_PLACES; i++) podium = changed(next(podium, 4000 + i))
    expect(podium.phase).toMatchObject({ name: 'podium', revealed: PRIZE_PLACES })
    expect(shownScreen(podium)).toBe('game')
  })

  it('leaves phones alone', () => {
    const room = guest(createRoom(code, sampleScored))
    const atGame = changed(show(room, 'show-game'))
    expect(playerSnapshot(atGame, atGame.players[0], 0)).toEqual(playerSnapshot(room, room.players[0], 0))
  })
})

describe('phone leaderboard', () => {
  it('lists the top 5 on phones', async () => {
    const { PHONE_TOP_ROWS } = await import('./snapshots')
    expect(PHONE_TOP_ROWS).toBe(5)
  })
})
