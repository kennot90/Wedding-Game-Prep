import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import path from 'node:path'
import express from 'express'
import { Server } from 'socket.io'
import type { ClientToServerEvents, ServerToClientEvents, SiteConfig } from '../../shared/protocol'
import { eventInfo } from '../../shared/event'
import { createAdminAuth } from './auth'
import { loadConfig } from './config'
import { loadEvent } from './event'
import { registerGame } from './game'
import { quizEditorRouter } from './quiz-editor'
import { slideshowRouter } from './slideshow'
import { createSeatingRouter } from './seating'

const config = loadConfig(process.env)
const event = loadEvent(config.contentDir)
const app = express()
const http = createServer(app)
const io = new Server<ClientToServerEvents, ServerToClientEvents>(http, { pingInterval: 10_000, pingTimeout: 8_000 })
const auth = createAdminAuth(config.adminPassword)
const slides = slideshowRouter({
  contentDir: config.contentDir,
  dataDir: config.dataDir,
  albums: event.albums,
  event: eventInfo(event),
  auth,
})

app.disable('x-powered-by')
app.use((_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  next()
})

app.get('/healthz', (_req, res) => {
  res.json({ ok: true })
})
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send('User-agent: *\nDisallow: /\n')
})
app.get('/api/config', (_req, res) => {
  const body: SiteConfig = {
    roomCode: config.roomCode,
    languages: game.hostRoom().quiz.languages,
    publicUrl: config.publicUrl,
    map: config.map,
    event: slides.readEvent(),
  }
  res.json(body)
})

const game = registerGame({ io, config, auth })
app.use('/media/quiz', game.mediaRouter)
app.use(quizEditorRouter({ config, auth, game }))
app.use(slides.router)
app.use(createSeatingRouter({ config, auth }))

if (config.production && existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist, { index: false }))
  app.get('*', (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')))
}

// A deploy (docker compose up) stops the container with SIGTERM. Without a handler the game kept only its last save
// (up to 0.5 s old: a guest who had just joined was asked for their name again), and node as the container's PID 1
// may sit out Docker's 10 s grace before SIGKILL. Closing saves first; phones see a dropped connection and rejoin.
for (const signal of ['SIGTERM', 'SIGINT'] as const)
  process.once(signal, () => {
    console.info(`${signal}: saving the game and closing`)
    setTimeout(() => process.exit(0), 3000).unref()
    io.close(() => process.exit(0))
    http.closeAllConnections()
  })

http.listen(config.port, () => {
  console.info(`server listening on :${config.port}, room ${config.roomCode}, public ${config.publicUrl}`)
})
