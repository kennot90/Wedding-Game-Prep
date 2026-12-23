import { z } from 'zod'
import {
  NICKNAME_MAX,
  hasVisibleCharacter,
  PlayerTokenSchema,
  RoomCodeSchema,
  type JoinResponse,
  type PlayerToken,
  type RoomCode,
} from '../../../../shared/protocol'

// The phone's path from opening /play to being a player in the room, as a pure state machine.
// The session hook performs the side effects (fetch, socket emits, storage) and feeds results back as events.

export type JoinError = Extract<JoinResponse, { ok: false }>['error'] | 'timeout'

/** What the phone remembers per room. The name outlives the token, so a guest who left sees it prefilled. */
export interface Saved {
  token: PlayerToken | null
  name: string
}

/** Why the name form shows: a normal visit, or the host started a new game and the old token is gone. */
export type NameIntro = 'welcome' | 'new-game'

export type JoinState =
  | { step: 'finding-room' }
  | { step: 'no-room' }
  | { step: 'language'; room: RoomCode; name: string }
  | { step: 'name'; room: RoomCode; name: string; intro: NameIntro; error: JoinError | null }
  /** `token` set means a rejoin (refresh, phone unlock): no form is shown and a lost ack retries quietly. */
  | { step: 'joining'; room: RoomCode; name: string; token: PlayerToken | null; attempt: number }
  | { step: 'joined'; room: RoomCode; name: string; token: PlayerToken }
  /** The same guest joined from another tab or window (a second QR scan), which now plays for them. */
  | { step: 'elsewhere'; room: RoomCode; name: string; token: PlayerToken }
  | { step: 'kicked' }

export type JoinEvent =
  | { type: 'room-found'; room: RoomCode; saved: Saved | null }
  | { type: 'room-missing' }
  | { type: 'retry-room' }
  | { type: 'language-picked' }
  | { type: 'back' }
  | { type: 'name-changed'; name: string }
  | { type: 'name-submitted' }
  | { type: 'join-ok'; token: PlayerToken }
  | { type: 'join-failed'; error: JoinError }
  /** The guest chose Leave game. */
  | { type: 'left' }
  /** The connection dropped, or the server no longer knows this connection as the guest: present the token again. */
  | { type: 'connection-lost' }
  /** The server handed this guest to another tab. */
  | { type: 'replaced' }
  /** The guest is on this tab: it was shown, or they tapped Play here. `saved` is what the phone has stored now. */
  | { type: 'play-here'; saved: Saved | null }

export const initialJoin: JoinState = { step: 'finding-room' }

export function joinReducer(state: JoinState, event: JoinEvent): JoinState {
  switch (event.type) {
    case 'room-found':
      if (state.step !== 'finding-room') return state
      return event.saved?.token
        ? { step: 'joining', room: event.room, name: event.saved.name, token: event.saved.token, attempt: 0 }
        : { step: 'language', room: event.room, name: event.saved?.name ?? '' }
    case 'room-missing':
      return state.step === 'finding-room' ? { step: 'no-room' } : state
    case 'retry-room':
      return state.step === 'no-room' ? { step: 'finding-room' } : state
    case 'language-picked':
      return state.step === 'language' ? nameStep(state.room, state.name, 'welcome') : state
    case 'back':
      return state.step === 'name' ? { step: 'language', room: state.room, name: state.name } : state
    case 'name-changed':
      return state.step === 'name' ? { ...state, name: event.name, error: null } : state
    case 'name-submitted':
      if (state.step !== 'name' || nicknameProblem(state.name) !== null) return state
      return { step: 'joining', room: state.room, name: state.name.trim(), token: null, attempt: 0 }
    case 'join-ok':
      if (state.step !== 'joining' && state.step !== 'joined') return state
      return { step: 'joined', room: state.room, name: state.name, token: event.token }
    case 'join-failed':
      return afterJoinFailed(state, event.error)
    case 'left':
      return state.step === 'joined' || (state.step === 'joining' && state.token)
        ? nameStep(state.room, state.name, 'welcome')
        : state
    case 'connection-lost':
      if (state.step === 'joined') return rejoining(state.room, { token: state.token, name: state.name })
      return state.step === 'joining' && state.token ? { ...state, attempt: state.attempt + 1 } : state
    case 'replaced':
      if (state.step !== 'joined' && state.step !== 'joining') return state
      return state.token ? { step: 'elsewhere', room: state.room, name: state.name, token: state.token } : state
    case 'play-here':
      return playHere(state, event.saved)
    default: {
      const _exhaustive: never = event
      return _exhaustive
    }
  }
}

/**
 * Tabs share one stored token, so the phone plays as whoever it last joined as. Another tab may have joined the new
 * game after a reset, or as a different guest after Leave game: this tab follows it rather than asking for a name
 * again (a second guest) or presenting a token the server has forgotten.
 */
function playHere(state: JoinState, saved: Saved | null): JoinState {
  const stored = saved?.token ? { token: saved.token, name: saved.name } : null
  switch (state.step) {
    case 'elsewhere':
      return rejoining(state.room, stored ?? state)
    case 'joined':
    case 'joining':
      return state.token && stored && stored.token !== state.token ? rejoining(state.room, stored) : state
    case 'language':
    case 'name':
      return stored ? rejoining(state.room, stored) : state
    case 'finding-room':
    case 'no-room':
    case 'kicked':
      return state
    default: {
      const _exhaustive: never = state
      return _exhaustive
    }
  }
}

function rejoining(room: RoomCode, who: { token: PlayerToken; name: string }): JoinState {
  return { step: 'joining', room, name: who.name, token: who.token, attempt: 0 }
}

function afterJoinFailed(state: JoinState, error: JoinError): JoinState {
  if (state.step !== 'joining' && state.step !== 'joined') return state
  if (error === 'kicked') return { step: 'kicked' }
  // A known guest (token) whose ack was lost tries again rather than being asked for their name.
  if (error === 'timeout' && state.step === 'joining' && state.token) return { ...state, attempt: state.attempt + 1 }
  if (error === 'timeout' && state.step === 'joined')
    return { step: 'joining', room: state.room, name: state.name, token: state.token, attempt: 0 }
  if (error === 'new-game') return nameStep(state.room, state.name, 'new-game')
  return { ...nameStep(state.room, state.name, 'welcome'), error }
}

function nameStep(room: RoomCode, name: string, intro: NameIntro): Extract<JoinState, { step: 'name' }> {
  return { step: 'name', room, name, intro, error: null }
}

/** Whether a failed join means the stored token is useless (host reset, new room) and must be forgotten. */
export function forgetsToken(error: JoinError): boolean {
  return error === 'invalid' || error === 'room-not-found' || error === 'new-game'
}

export type NicknameProblem = 'empty' | 'too-long'

/** Mirrors JoinRequestSchema: trimmed, 1 to NICKNAME_MAX UTF-16 units (an emoji counts as 2, as in zod). */
export function nicknameProblem(name: string): NicknameProblem | null {
  const trimmed = name.trim()
  if (!hasVisibleCharacter(trimmed)) return 'empty'
  if (trimmed.length > NICKNAME_MAX) return 'too-long'
  return null
}

/** ?room= wins (the QR code carries it), else the server's configured room. */
export function roomFromSearch(search: string): RoomCode | null {
  const parsed = RoomCodeSchema.safeParse(new URLSearchParams(search).get('room'))
  return parsed.success ? parsed.data : null
}

const SiteConfigSchema = z.object({ roomCode: RoomCodeSchema })

export function parseConfigRoom(body: unknown): RoomCode | null {
  const parsed = SiteConfigSchema.safeParse(body)
  return parsed.success ? parsed.data.roomCode : null
}

export const tokenKey = (room: RoomCode) => `player-token:${room}`
export const nameKey = (room: RoomCode) => `player-name:${room}`

const SavedNameSchema = z.string().trim().min(1).max(NICKNAME_MAX)

/** A token without a name cannot rejoin (the join needs a name), so it is ignored. */
export function parseSaved(token: string | null, name: string | null): Saved | null {
  const n = SavedNameSchema.safeParse(name)
  if (!n.success) return null
  const t = PlayerTokenSchema.safeParse(token)
  return { token: t.success ? t.data : null, name: n.data }
}
