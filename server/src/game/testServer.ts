import { createServer } from 'node:http'
import express from 'express'
import { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/protocol'
import { createAdminAuth } from '../auth'
import type { loadConfig } from '../config'
import { registerGame } from './index'

// A real game server on a free port, for the socket tests.

export function until<T>(read: () => T | undefined): Promise<T> {
  const started = Date.now()
  return new Promise((resolve, reject) => {
    const poll = () => {
      const value = read()
      if (value !== undefined) resolve(value)
      else if (Date.now() - started > 8000) reject(new Error('Snapshot did not arrive'))
      else setTimeout(poll, 10)
    }
    poll()
  })
}

export async function serve(config: ReturnType<typeof loadConfig>) {
  const app = express()
  const http = createServer(app)
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(http)
  app.use('/media/quiz', registerGame({ io, config, auth: createAdminAuth(config.adminPassword) }).mediaRouter)
  const close = () => new Promise<void>((resolve) => io.close(() => resolve()))
  try {
    await new Promise<void>((resolve, reject) => {
      http.once('error', reject)
      http.listen(0, '127.0.0.1', resolve)
    })
  } catch (error) {
    await close()
    throw error
  }
  const address = http.address()
  if (!address || typeof address === 'string') throw new Error('No listening address')
  return { url: `http://127.0.0.1:${address.port}`, close }
}
