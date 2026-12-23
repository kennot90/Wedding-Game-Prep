import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import {
  AdminAuthRequestSchema,
  AdminCommandRequestSchema,
  AdminWatchRequestSchema,
  AnswerRequestSchema,
  JoinRequestSchema,
  PlayerIdSchema,
  PlayerTokenSchema,
  SetLangRequestSchema,
  WatchRequestSchema,
  type JoinRequest,
  type PlayerId,
  type RoomCode,
} from '../../../shared/protocol'
import { shortAgent } from './agent'
import { answer, timeout } from './answers'
import { runDue } from './auto'
import type { GameDeps } from './index'
import { type Change, type Room } from './model'
import { command, disconnect, join, leave } from './room'
import { playerSnapshot } from './snapshots'

export function roleRoom(code: RoomCode, role: string) {
  return `game:${code}:${role}`
}

function reply(ack: unknown, response: unknown) {
  if (typeof ack === 'function') ack(response)
}

/** One short line per guest event for the night: no tokens, no IP addresses. */
function logGuest(event: string, name: string | null, detail: string) {
  console.info(`[guest] ${event} ${name === null ? '(not joined)' : JSON.stringify(name)} ${detail}`)
}

function parsed<T>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  request: unknown,
  ack: unknown,
  act: (value: T) => void,
) {
  const result = schema.safeParse(request)
  if (!result.success) {
    reply(ack, { ok: false, error: 'invalid' })
    return
  }
  act(result.data)
}

export function registerSockets(
  deps: GameDeps,
  rooms: Map<RoomCode, Room>,
  changed: (room: Room) => void,
  refresh: (room: Room) => void,
) {
  const { io, config, auth } = deps
  /** A retried first join becomes a rejoin with the token the lost ack carried. The key is saved with the guest. */
  function withKnownKey(room: Room, req: JoinRequest): JoinRequest {
    if (req.token || !req.joinKey) return req
    const known = room.players.find((p) => p.joinKey === req.joinKey && p.presence.kind !== 'left')
    return known ? { ...req, token: known.token } : req
  }
  io.on('connection', (socket) => {
    const agent = shortAgent(socket.handshake.headers['user-agent'])
    function playerRoom() {
      for (const room of rooms.values()) {
        const player = room.players.find((p) => p.presence.kind === 'online' && p.presence.socketId === socket.id)
        if (player) return { room, player }
      }
    }
    function apply(result: Change, ack?: unknown) {
      if (result.ok) changed(result.room)
      reply(ack, result.ok ? { ok: true } : result)
    }
    socket.on('player:join', (request, ack) =>
      parsed(JoinRequestSchema, request, ack, (asked) => {
        const room = rooms.get(asked.room)
        if (!room) {
          logGuest('join refused', asked.name, `room-not-found, ${agent}`)
          reply(ack, { ok: false, error: 'room-not-found' })
          return
        }
        const req = withKnownKey(room, asked)
        const id = PlayerIdSchema.parse(randomBytes(16).toString('hex'))
        const token = PlayerTokenSchema.parse(randomBytes(32).toString('hex'))
        const result = join(room, req, { id, token, socketId: socket.id }, Date.now())
        if (!result.ok) {
          logGuest('join refused', req.name, `${result.error}, ${agent}`)
          reply(ack, result)
          return
        }
        const player = result.room.players.find(
          (p) =>
            p.presence.kind === 'online' && p.presence.socketId === socket.id && (p.token === req.token || p.id === id),
        )
        if (!player) return
        const previous = room.players.find((p) => p.id === player.id)
        // Another tab or an older connection of this guest: it stops being the guest, and is told so below.
        const replaced =
          previous?.presence.kind === 'online' && previous.presence.socketId !== socket.id
            ? io.sockets.sockets.get(previous.presence.socketId)
            : undefined
        replaced?.leave(roleRoom(room.code, `player:${player.id}`))
        for (const membership of socket.rooms)
          if (membership.startsWith('game:') && membership.includes(':player:')) socket.leave(membership)
        const prior = playerRoom()
        if (prior && prior.player.id !== player.id) {
          const disconnected = disconnect(prior.room, socket.id)
          if (prior.room.code === room.code)
            result.room.players = result.room.players.map((p) =>
              p.id === prior.player.id ? { ...p, presence: { kind: 'offline' } } : p,
            )
          else changed(disconnected)
        }
        socket.join(roleRoom(room.code, `player:${player.id}`))
        changed(result.room)
        const how = asked.token ? 'rejoin' : req.token ? 'rejoin after lost ack' : 'join'
        logGuest(how, player.name, `${agent}${replaced ? ', replaced its other connection' : ''}`)
        reply(ack, { ok: true, token: player.token, playerId: player.id })
        // The client reads a server-side disconnect as "this guest is now playing elsewhere" and does not reconnect
        // by itself, so two tabs never take the guest back and forth. After `changed`, so its disconnect is a no-op.
        replaced?.disconnect()
      }),
    )
    socket.on('player:draft', (request, ...rest: unknown[]) =>
      parsed(AnswerRequestSchema, request, rest[0], (req) => {
        const joined = playerRoom()
        if (!joined) {
          reply(rest[0], { ok: false, error: 'not-joined' })
          return
        }
        apply(answer(joined.room, joined.player.id, req, false, Date.now()), rest[0])
      }),
    )
    socket.on('player:submit', (request, ack) =>
      parsed(AnswerRequestSchema, request, ack, (req) => {
        const joined = playerRoom()
        if (!joined) {
          logGuest('answer refused', null, `not-joined, ${agent}`)
          reply(ack, { ok: false, error: 'not-joined' })
          return
        }
        const now = Date.now()
        const result = answer(timeout(joined.room, now), joined.player.id, req, true, now)
        if (!result.ok) logGuest('answer refused', joined.player.name, result.error)
        apply(result, ack)
      }),
    )
    socket.on('player:lang', (request, ...rest: unknown[]) =>
      parsed(SetLangRequestSchema, request, rest[0], (req) => {
        const joined = playerRoom()
        if (!joined) {
          reply(rest[0], { ok: false, error: 'not-joined' })
          return
        }
        changed({
          ...joined.room,
          players: joined.room.players.map((p) => (p.id === joined.player.id ? { ...p, lang: req.lang } : p)),
        })
        reply(rest[0], { ok: true })
      }),
    )
    socket.on('player:leave', (...args: unknown[]) => {
      const ack = args[0]
      const joined = playerRoom()
      if (!joined) {
        reply(ack, { ok: false, error: 'not-joined' })
        return
      }
      const result = leave(joined.room, socket.id)
      if (result.ok) socket.leave(roleRoom(joined.room.code, `player:${joined.player.id}`))
      apply(result, ack)
    })
    socket.on('screen:watch', (request, ack) =>
      parsed(WatchRequestSchema, request, ack, (req) => {
        const room = rooms.get(req.room)
        if (!room) {
          reply(ack, { ok: false, error: 'room-not-found' })
          return
        }
        socket.join(roleRoom(room.code, 'screen'))
        refresh(room)
        reply(ack, { ok: true })
      }),
    )
    socket.on('admin:auth', (request, ack) =>
      parsed(AdminAuthRequestSchema, request, ack, (req) => reply(ack, auth.login(req.password, Date.now()))),
    )
    socket.on('admin:watch', (request, ack) =>
      parsed(AdminWatchRequestSchema, request, ack, (req) => {
        if (!auth.verify(req.token)) {
          reply(ack, { ok: false, error: 'unauthorized' })
          return
        }
        const room = rooms.get(config.roomCode)
        if (!room) {
          reply(ack, { ok: false, error: 'room-not-found' })
          return
        }
        socket.join(roleRoom(room.code, 'admin'))
        refresh(room)
        reply(ack, { ok: true })
      }),
    )
    socket.on('admin:command', (request, ack) =>
      parsed(AdminCommandRequestSchema, request, ack, (req) => {
        if (!auth.verify(req.token)) {
          reply(ack, { ok: false, error: 'unauthorized' })
          return
        }
        const room = rooms.get(config.roomCode)
        if (!room) {
          reply(ack, { ok: false, error: 'room-not-found' })
          return
        }
        const now = Date.now()
        // A step that is due but whose timer has not fired yet happens first, so a Next aimed at the old stage
        // is refused as stale instead of skipping the stage after it.
        const result = command(runDue(room, now), req.command, now)
        if (result.ok && req.command.type === 'kick') {
          const player = result.room.players.find((p) => req.command.type === 'kick' && p.id === req.command.playerId)
          if (player) {
            io.to(roleRoom(room.code, `player:${player.id}`)).emit(
              'player:snapshot',
              playerSnapshot(result.room, player, now),
            )
            io.in(roleRoom(room.code, `player:${player.id}`)).socketsLeave(roleRoom(room.code, `player:${player.id}`))
          }
        }
        apply(result, ack)
        if (result.ok && req.command.type === 'reset') {
          // A transport close makes phones reconnect; their old token then gets `new-game` and they ask for the name again.
          for (const player of room.players) {
            io.in(roleRoom(room.code, `player:${player.id}`)).socketsLeave(roleRoom(room.code, `player:${player.id}`))
            if (player.presence.kind === 'online') io.sockets.sockets.get(player.presence.socketId)?.conn.close()
          }
        }
      }),
    )
    socket.on('disconnect', (reason) => {
      const joined = playerRoom()
      if (!joined) return
      logGuest('disconnect', joined.player.name, reason)
      changed(disconnect(joined.room, socket.id))
    })
  })
}
