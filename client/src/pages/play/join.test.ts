import { describe, expect, it } from 'vitest'
import { PlayerTokenSchema, RoomCodeSchema } from '../../../../shared/protocol'
import {
  forgetsToken,
  initialJoin,
  joinReducer,
  nicknameProblem,
  parseConfigRoom,
  parseSaved,
  roomFromSearch,
  tokenKey,
  type JoinEvent,
  type JoinState,
} from './join'

const room = RoomCodeSchema.parse('1234')
const token = PlayerTokenSchema.parse('tok-0123456789abcdef')

function run(events: JoinEvent[], from: JoinState = initialJoin): JoinState {
  return events.reduce(joinReducer, from)
}

describe('join flow', () => {
  it('a new guest picks a language, then a name, then joins', () => {
    let s = run([{ type: 'room-found', room, saved: null }])
    expect(s).toEqual({ step: 'language', room, name: '' })
    s = run([{ type: 'language-picked' }, { type: 'name-changed', name: '  小明 🎉 ' }, { type: 'name-submitted' }], s)
    expect(s).toEqual({ step: 'joining', room, name: '小明 🎉', token: null, attempt: 0 })
    s = joinReducer(s, { type: 'join-ok', token })
    expect(s).toEqual({ step: 'joined', room, name: '小明 🎉', token })
  })

  it('a refresh with a stored token rejoins without asking for the name', () => {
    const s = run([{ type: 'room-found', room, saved: { token, name: 'Priya' } }])
    expect(s).toEqual({ step: 'joining', room, name: 'Priya', token, attempt: 0 })
  })

  it('a blank or too-long name is not submitted', () => {
    const atName = run([{ type: 'room-found', room, saved: null }, { type: 'language-picked' }])
    expect(run([{ type: 'name-changed', name: '   ' }, { type: 'name-submitted' }], atName).step).toBe('name')
    expect(run([{ type: 'name-changed', name: 'x'.repeat(17) }, { type: 'name-submitted' }], atName).step).toBe('name')
  })

  it('back from the name step keeps what was typed', () => {
    const s = run([
      { type: 'room-found', room, saved: null },
      { type: 'language-picked' },
      { type: 'name-changed', name: 'Mei' },
      { type: 'back' },
    ])
    expect(s).toEqual({ step: 'language', room, name: 'Mei' })
    expect(joinReducer(s, { type: 'language-picked' })).toMatchObject({ step: 'name', name: 'Mei' })
  })

  it('room-not-found and invalid return to the name step with the error and the name kept', () => {
    const joining: JoinState = { step: 'joining', room, name: 'Mei', token: null, attempt: 0 }
    expect(joinReducer(joining, { type: 'join-failed', error: 'room-not-found' })).toEqual({
      step: 'name',
      room,
      name: 'Mei',
      intro: 'welcome',
      error: 'room-not-found',
    })
    expect(joinReducer(joining, { type: 'join-failed', error: 'invalid' })).toEqual({
      step: 'name',
      room,
      name: 'Mei',
      intro: 'welcome',
      error: 'invalid',
    })
  })

  it('typing again clears the error', () => {
    const s: JoinState = { step: 'name', room, name: 'Mei', intro: 'welcome', error: 'invalid' }
    expect(joinReducer(s, { type: 'name-changed', name: 'Mei2' })).toEqual({
      step: 'name',
      room,
      name: 'Mei2',
      intro: 'welcome',
      error: null,
    })
  })

  it('a kicked guest lands on the kicked screen, from a join or a rejoin', () => {
    const joining: JoinState = { step: 'joining', room, name: 'Mei', token, attempt: 0 }
    const joined: JoinState = { step: 'joined', room, name: 'Mei', token }
    expect(joinReducer(joining, { type: 'join-failed', error: 'kicked' })).toEqual({ step: 'kicked' })
    expect(joinReducer(joined, { type: 'join-failed', error: 'kicked' })).toEqual({ step: 'kicked' })
  })

  it('a lost ack on a rejoin retries quietly instead of asking for the name', () => {
    const s = joinReducer(
      { step: 'joining', room, name: 'Mei', token, attempt: 0 },
      { type: 'join-failed', error: 'timeout' },
    )
    expect(s).toEqual({ step: 'joining', room, name: 'Mei', token, attempt: 1 })
    expect(
      joinReducer({ step: 'joined', room, name: 'Mei', token }, { type: 'join-failed', error: 'timeout' }),
    ).toEqual({
      step: 'joining',
      room,
      name: 'Mei',
      token,
      attempt: 0,
    })
  })

  it('a lost ack on a first join shows the form again, so a retry is the guest’s choice', () => {
    const s = joinReducer(
      { step: 'joining', room, name: 'Mei', token: null, attempt: 0 },
      { type: 'join-failed', error: 'timeout' },
    )
    expect(s).toEqual({ step: 'name', room, name: 'Mei', intro: 'welcome', error: 'timeout' })
  })

  it('a failed rejoin (server reset) asks for the name, prefilled', () => {
    const s = joinReducer(
      { step: 'joining', room, name: 'Mei', token, attempt: 0 },
      { type: 'join-failed', error: 'invalid' },
    )
    expect(s).toEqual({ step: 'name', room, name: 'Mei', intro: 'welcome', error: 'invalid' })
    expect(forgetsToken('invalid')).toBe(true)
    expect(forgetsToken('room-not-found')).toBe(true)
    expect(forgetsToken('kicked')).toBe(false)
    expect(forgetsToken('timeout')).toBe(false)
  })

  it('the host starting a new game asks for the name again, prefilled, under the new-game heading', () => {
    const fromRefresh = joinReducer(
      { step: 'joining', room, name: 'Mei', token, attempt: 0 },
      { type: 'join-failed', error: 'new-game' },
    )
    const fromReconnect = joinReducer(
      { step: 'joined', room, name: 'Mei', token },
      { type: 'join-failed', error: 'new-game' },
    )
    const expected = { step: 'name', room, name: 'Mei', intro: 'new-game', error: null }
    expect(fromRefresh).toEqual(expected)
    expect(fromReconnect).toEqual(expected)
    expect(forgetsToken('new-game')).toBe(true)
    // Typing keeps the heading; one tap on Join sends a fresh, token-less join.
    expect(joinReducer(fromRefresh, { type: 'name-changed', name: 'Mei L' })).toMatchObject({ intro: 'new-game' })
    expect(joinReducer(fromRefresh, { type: 'name-submitted' })).toEqual({
      step: 'joining',
      room,
      name: 'Mei',
      token: null,
      attempt: 0,
    })
  })

  it('leaving returns to the name step with the name kept, and only from a joined game', () => {
    const joined: JoinState = { step: 'joined', room, name: 'Mei', token }
    expect(joinReducer(joined, { type: 'left' })).toEqual({
      step: 'name',
      room,
      name: 'Mei',
      intro: 'welcome',
      error: null,
    })
    const joining: JoinState = { step: 'joining', room, name: 'Mei', token: null, attempt: 0 }
    expect(joinReducer(joining, { type: 'left' })).toBe(joining)
  })

  it('a saved name without a token (left earlier) prefills the form instead of rejoining', () => {
    expect(run([{ type: 'room-found', room, saved: { token: null, name: 'Mei' } }])).toEqual({
      step: 'language',
      room,
      name: 'Mei',
    })
  })

  it('a missing room can be retried', () => {
    const s = run([{ type: 'room-missing' }])
    expect(s).toEqual({ step: 'no-room' })
    expect(joinReducer(s, { type: 'retry-room' })).toEqual({ step: 'finding-room' })
  })

  it('ignores events that do not belong to the current step', () => {
    const joined: JoinState = { step: 'joined', room, name: 'Mei', token }
    expect(joinReducer(joined, { type: 'name-submitted' })).toBe(joined)
    expect(joinReducer(joined, { type: 'room-found', room, saved: null })).toBe(joined)
    expect(joinReducer({ step: 'kicked' }, { type: 'join-ok', token })).toEqual({ step: 'kicked' })
  })
})

describe('nickname', () => {
  it('accepts CJK and emoji and counts like the server (UTF-16 units, trimmed)', () => {
    expect(nicknameProblem('陈太太')).toBeNull()
    expect(nicknameProblem('Jon 🎉')).toBeNull()
    expect(nicknameProblem('  ' + 'a'.repeat(16) + '  ')).toBeNull()
    expect(nicknameProblem('a'.repeat(15) + '🎉')).toBe('too-long')
    expect(nicknameProblem(' ')).toBe('empty')
    expect(nicknameProblem('\u200b\u200b')).toBe('empty')
  })
})

describe('another tab takes the guest', () => {
  const joined: JoinState = { step: 'joined', room, name: 'XY', token }

  it('a joined tab steps aside, and comes back as a rejoin with its token', () => {
    const aside = joinReducer(joined, { type: 'replaced' })
    expect(aside).toEqual({ step: 'elsewhere', room, name: 'XY', token })
    const back = joinReducer(aside, { type: 'play-here', saved: { token, name: 'XY' } })
    expect(back).toEqual({ step: 'joining', room, name: 'XY', token, attempt: 0 })
  })

  it('a tab rejoining with its token also steps aside', () => {
    const rejoining: JoinState = { step: 'joining', room, name: 'XY', token, attempt: 2 }
    expect(joinReducer(rejoining, { type: 'replaced' }).step).toBe('elsewhere')
  })

  it('a guest still joining for the first time, or on the form, is not affected', () => {
    const fresh: JoinState = { step: 'joining', room, name: 'XY', token: null, attempt: 0 }
    expect(joinReducer(fresh, { type: 'replaced' })).toBe(fresh)
    const atName = run([{ type: 'room-found', room, saved: null }, { type: 'language-picked' }])
    expect(joinReducer(atName, { type: 'replaced' })).toBe(atName)
    expect(joinReducer(joined, { type: 'play-here', saved: { token, name: 'XY' } })).toBe(joined)
  })
})

describe('tabs share what the phone stored', () => {
  const other = PlayerTokenSchema.parse('tok-fedcba9876543210')
  const joined: JoinState = { step: 'joined', room, name: 'XY', token }
  const aside: JoinState = { step: 'elsewhere', room, name: 'XY', token }

  it('a tab shown after the other tab joined the new game (host reset) plays as that guest', () => {
    expect(joinReducer(aside, { type: 'play-here', saved: { token: other, name: 'XY' } })).toEqual({
      step: 'joining',
      room,
      name: 'XY',
      token: other,
      attempt: 0,
    })
  })

  it('a tab on the name form follows a join made in another tab instead of adding a second guest', () => {
    const atName: JoinState = { step: 'name', room, name: 'XY', intro: 'new-game', error: null }
    expect(joinReducer(atName, { type: 'play-here', saved: { token: other, name: 'XY' } })).toMatchObject({
      step: 'joining',
      token: other,
    })
    expect(joinReducer(atName, { type: 'play-here', saved: { token: null, name: 'XY' } })).toBe(atName)
    expect(joinReducer(atName, { type: 'play-here', saved: null })).toBe(atName)
  })

  it('one phone, one guest: a tab still holding the first guest switches to the one joined after Leave game', () => {
    expect(joinReducer(joined, { type: 'play-here', saved: { token: other, name: 'Wife' } })).toEqual({
      step: 'joining',
      room,
      name: 'Wife',
      token: other,
      attempt: 0,
    })
  })

  it('with nothing stored (the other tab left), a shown tab asks the server with its own token', () => {
    expect(joinReducer(aside, { type: 'play-here', saved: { token: null, name: 'XY' } })).toMatchObject({
      step: 'joining',
      token,
    })
  })
})

describe('a dropped connection', () => {
  it('turns a joined guest into a rejoin, so the token goes out again once connected and shown', () => {
    const joined: JoinState = { step: 'joined', room, name: 'XY', token }
    expect(joinReducer(joined, { type: 'connection-lost' })).toEqual({
      step: 'joining',
      room,
      name: 'XY',
      token,
      attempt: 0,
    })
  })

  it('during a rejoin counts as a new attempt, and leaves a first join and the form alone', () => {
    const rejoining: JoinState = { step: 'joining', room, name: 'XY', token, attempt: 1 }
    expect(joinReducer(rejoining, { type: 'connection-lost' })).toMatchObject({ attempt: 2 })
    const first: JoinState = { step: 'joining', room, name: 'XY', token: null, attempt: 0 }
    expect(joinReducer(first, { type: 'connection-lost' })).toBe(first)
    const aside: JoinState = { step: 'elsewhere', room, name: 'XY', token }
    expect(joinReducer(aside, { type: 'connection-lost' })).toBe(aside)
  })

  it('Leave game still works while reconnecting', () => {
    const rejoining: JoinState = { step: 'joining', room, name: 'XY', token, attempt: 0 }
    expect(joinReducer(rejoining, { type: 'left' })).toMatchObject({ step: 'name', intro: 'welcome' })
  })
})

describe('room and storage boundaries', () => {
  it('takes a valid ?room= and ignores a malformed one', () => {
    expect(roomFromSearch('?room=1234')).toBe('1234')
    expect(roomFromSearch('?room=12a4')).toBeNull()
    expect(roomFromSearch('')).toBeNull()
  })

  it('parses the config room code', () => {
    expect(parseConfigRoom({ roomCode: '4821', publicUrl: 'https://x' })).toBe('4821')
    expect(parseConfigRoom({ roomCode: 4821 })).toBeNull()
    expect(parseConfigRoom(null)).toBeNull()
  })

  it('restores a session with a valid token and name, and keeps a name on its own for prefill', () => {
    expect(parseSaved('tok-0123456789abcdef', 'Mei')).toEqual({ token, name: 'Mei' })
    expect(parseSaved('short', 'Mei')).toEqual({ token: null, name: 'Mei' })
    expect(parseSaved(null, 'Mei')).toEqual({ token: null, name: 'Mei' })
    expect(parseSaved('tok-0123456789abcdef', null)).toBeNull()
    expect(parseSaved(null, null)).toBeNull()
  })

  it('stores the token per room', () => {
    expect(tokenKey(room)).toBe('player-token:1234')
  })
})
