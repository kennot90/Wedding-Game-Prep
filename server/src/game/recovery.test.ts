import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { Server } from 'socket.io'
import { expect, it, vi } from 'vitest'
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/protocol'
import { createAdminAuth } from '../auth'
import { loadConfig } from '../config'
import { sampleQuiz } from '../sampleQuiz'
import { registerGame } from './index'
import { RoomSchema } from './model'
import { command, createRoom } from './room'
import { saveRooms } from './storage'
import { z } from 'zod'

it('re-arms a restored running question and persists the automatic reveal', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'wedding-recovery-'))
  const config = loadConfig({ DATA_DIR: directory, CONTENT_DIR: path.join(directory, 'content') })
  const http = createServer()
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http)
  vi.useFakeTimers()
  try {
    vi.setSystemTime(1000)
    const started = command(createRoom(config.roomCode, sampleQuiz), { type: 'start' }, 1000)
    if (!started.ok) throw new Error(started.error)
    saveRooms(config, [started.room], 45_900)
    vi.setSystemTime(1_000_000)
    registerGame({ io, config, auth: createAdminAuth(config.adminPassword) })
    await vi.advanceTimersByTimeAsync(1700)
    const saved = z
      .object({ rooms: z.array(RoomSchema) })
      .parse(JSON.parse(readFileSync(path.join(directory, 'game-state.json'), 'utf8')))
    expect(saved.rooms[0].phase).toMatchObject({ name: 'reveal', index: 0 })
  } finally {
    await new Promise<void>((resolve) => io.close(() => resolve()))
    vi.useRealTimers()
    rmSync(directory, { recursive: true, force: true })
  }
})

it('carries on auto-run after a restart: a saved reveal keeps its time left and moves on by itself', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'wedding-recovery-auto-'))
  const config = loadConfig({ DATA_DIR: directory, CONTENT_DIR: path.join(directory, 'content') })
  const http = createServer()
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http)
  vi.useFakeTimers()
  try {
    const started = command(createRoom(config.roomCode, sampleQuiz), { type: 'start' }, 1000)
    if (!started.ok) throw new Error(started.error)
    const revealed = command(started.room, { type: 'next', from: 'question:0' }, 2000)
    if (!revealed.ok) throw new Error(revealed.error)
    // Question 0 is the practice round: saved 5 s into its 6 s reveal (practiceSec); the server is down much longer.
    saveRooms(config, [revealed.room], 7000)
    vi.setSystemTime(1_000_000)
    registerGame({ io, config, auth: createAdminAuth(config.adminPassword) })
    const phase = () =>
      z
        .object({ rooms: z.array(RoomSchema) })
        .parse(JSON.parse(readFileSync(path.join(directory, 'game-state.json'), 'utf8'))).rooms[0].phase
    await vi.advanceTimersByTimeAsync(500)
    expect(phase()).toMatchObject({ name: 'reveal', index: 0 })
    await vi.advanceTimersByTimeAsync(1000)
    expect(phase()).toMatchObject({ name: 'leaderboard', index: 0, wait: { kind: 'running' } })
  } finally {
    await new Promise<void>((resolve) => io.close(() => resolve()))
    vi.useRealTimers()
    rmSync(directory, { recursive: true, force: true })
  }
})
