import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { describe, expect, it } from 'vitest'
import { PlayerIdSchema, PlayerTokenSchema } from '../../../shared/protocol'
import { loadConfig } from '../config'
import { loadRooms, saveRooms } from './storage'
import { answer, trackAllIn } from './answers'
import { command, join, leave } from './room'

describe('saved wedding game', () => {
  it('atomically restores identities, drafts, scores and remaining time excluding downtime', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'wedding-state-'))
    const config = loadConfig({ DATA_DIR: path.join(root, 'data'), CONTENT_DIR: path.join(root, 'content') })
    try {
      const rooms = loadRooms(config, 1000)
      const lobby = rooms.get(config.roomCode)!
      const joined = join(
        lobby,
        { room: config.roomCode, name: 'Guest', lang: 'en' },
        {
          id: PlayerIdSchema.parse('guest'),
          token: PlayerTokenSchema.parse('a-private-player-token'),
          socketId: 'socket',
        },
        1000,
      )
      if (!joined.ok) throw new Error(joined.error)
      const started = command(joined.room, { type: 'start' }, 1000)
      if (!started.ok) throw new Error(started.error)
      const q = started.room.quiz.questions[0]
      if (q.kind !== 'map') throw new Error('Expected map')
      const drafted = answer(
        started.room,
        started.room.players[0].id,
        { questionId: q.id, answer: { kind: 'map', guess: q.answer } },
        false,
        2000,
      )
      if (!drafted.ok) throw new Error(drafted.error)
      saveRooms(config, [drafted.room], 11_000)
      const restored = loadRooms(config, 1_000_000).get(config.roomCode)!
      expect(restored.phase).toMatchObject({ name: 'question', timer: { deadline: 1_020_000 } })
      expect(restored.players[0]).toEqual({ ...drafted.room.players[0], presence: { kind: 'offline' } })
      expect(JSON.parse(readFileSync(path.join(config.dataDir, 'game-state.json'), 'utf8')).version).toBe(1)
      const paused = command(restored, { type: 'pause' }, 1_005_000)
      if (!paused.ok) throw new Error(paused.error)
      saveRooms(config, [paused.room], 1_006_000)
      expect(loadRooms(config, 2_000_000).get(config.roomCode)?.phase).toMatchObject({
        timer: { kind: 'paused', remainingMs: 15_000 },
      })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('keeps a guest who left off the board, and drops a pending early reveal, after a restart', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'wedding-left-'))
    const config = loadConfig({ DATA_DIR: path.join(root, 'data'), CONTENT_DIR: path.join(root, 'content') })
    try {
      const lobby = loadRooms(config, 0).get(config.roomCode)!
      const identity = (n: number) => ({
        id: PlayerIdSchema.parse(`guest-${n}`),
        token: PlayerTokenSchema.parse(`a-private-player-token-${n}`),
        socketId: `socket-${n}`,
      })
      let room = lobby
      for (const n of [1, 2]) {
        const joined = join(room, { room: config.roomCode, name: `Guest ${n}`, lang: 'en' }, identity(n), 0)
        if (!joined.ok) throw new Error(joined.error)
        room = joined.room
      }
      const started = command(room, { type: 'start' }, 0)
      if (!started.ok) throw new Error(started.error)
      const left = leave(started.room, 'socket-1')
      if (!left.ok) throw new Error(left.error)
      // Guest 2 was the only one online and answered, so the early reveal was pending at the save.
      const q = left.room.quiz.questions[0]
      if (q.kind !== 'map' || left.room.phase.name !== 'question') throw new Error('Expected a map question')
      const answered = answer(
        left.room,
        identity(2).id,
        { questionId: q.id, answer: { kind: 'map', guess: q.answer } },
        true,
        500,
      )
      if (!answered.ok) throw new Error(answered.error)
      const pending = trackAllIn(answered.room, 500)
      expect(pending.phase).toMatchObject({ allInSince: 500 })
      saveRooms(config, [pending], 1000)
      const restored = loadRooms(config, 2000).get(config.roomCode)!
      expect(restored.players.map((p) => p.presence.kind)).toEqual(['left', 'offline'])
      // Everyone is offline after a restart, so the pending early reveal must not fire on load.
      expect(restored.phase).not.toHaveProperty('allInSince')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('fails loudly for an invalid quiz or corrupted saved state', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'wedding-invalid-'))
    const config = loadConfig({ DATA_DIR: root, CONTENT_DIR: path.join(root, 'content') })
    try {
      mkdirSync(config.contentDir)
      writeFileSync(path.join(config.contentDir, 'quiz.json'), '{"questions":[]}')
      expect(() => loadRooms(config, 0)).toThrow()
      rmSync(path.join(config.contentDir, 'quiz.json'))
      writeFileSync(path.join(config.dataDir, 'game-state.json'), '{"version":1,"rooms":[]}oops')
      expect(() => loadRooms(config, 0)).toThrow()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('remembers the big screen mode across a restart', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'wedding-screen-'))
    const config = loadConfig({ DATA_DIR: path.join(root, 'data'), CONTENT_DIR: path.join(root, 'content') })
    try {
      const lobby = loadRooms(config, 0).get(config.roomCode)!
      expect(lobby.screen).toBe('welcome')
      const shown = command(lobby, { type: 'show-game' }, 0)
      if (!shown.ok) throw new Error(shown.error)
      saveRooms(config, [shown.room], 1000)
      expect(loadRooms(config, 2000).get(config.roomCode)?.screen).toBe('game')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
  it('loads a save from the three-place podium and carries on to 1st place', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'wedding-old-podium-'))
    const config = loadConfig({ DATA_DIR: path.join(root, 'data'), CONTENT_DIR: path.join(root, 'content') })
    try {
      const lobby = loadRooms(config, 0).get(config.roomCode)!
      const joined = join(
        lobby,
        { room: config.roomCode, name: 'Guest', lang: 'en' },
        { id: PlayerIdSchema.parse('guest'), token: PlayerTokenSchema.parse('a-private-player-token'), socketId: 's' },
        0,
      )
      if (!joined.ok) throw new Error(joined.error)
      saveRooms(config, [joined.room], 1000)
      // As the old server wrote a finished podium: 3 of 3 places out, no wait, no map reveal time.
      const file = path.join(config.dataDir, 'game-state.json')
      const saved = JSON.parse(readFileSync(file, 'utf8'))
      const { mapRevealSec: _map, ...oldAuto } = saved.rooms[0].auto
      saved.rooms[0] = { ...saved.rooms[0], auto: oldAuto, phase: { name: 'podium', index: 5, revealed: 3 } }
      writeFileSync(file, JSON.stringify(saved))
      const restored = loadRooms(config, 50_000).get(config.roomCode)!
      expect(restored.auto.mapRevealSec).toBe(30)
      // Three places out of five now: the old save resumes mid-podium and auto-run carries on.
      expect(restored.phase).toEqual({
        name: 'podium',
        index: 5,
        revealed: 3,
        wait: { kind: 'running', deadline: 50_000 + restored.auto.podiumStepSec * 1000 },
      })
      let room = restored
      for (const revealed of [4, 5]) {
        const moved = command(room, { type: 'next', from: `podium:${revealed - 1}` }, 51_000)
        if (!moved.ok) throw new Error(moved.error)
        room = moved.room
        expect(room.phase).toMatchObject({ name: 'podium', revealed })
      }
      expect(command(room, { type: 'next', from: 'podium:5' }, 52_000)).toEqual({ ok: false, error: 'invalid-phase' })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
