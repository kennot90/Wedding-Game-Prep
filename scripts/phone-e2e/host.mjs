// The host side of a test game: starts a private server, and drives it over socket.io like the admin page does.
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { io } from 'socket.io-client'

/** Same as shared/protocol.ts stageKey: the server refuses a Next whose `from` is not the current stage. */
export const stageKey = (s) => (s.name === 'podium' ? `podium:${s.revealed}` : `${s.name}:${s.index ?? ''}`)

/** A production server on its own port and data folder, serving the built client. */
export async function startServer({ root, port, contentDir, password }) {
  // A server already on this port would be tested (and its game reset) in place of ours.
  const busy = await fetch(`http://localhost:${port}/`).then(
    () => true,
    () => false,
  )
  if (busy) throw new Error(`Port ${port} is already in use. Stop that server or pass --port.`)
  const dataDir = mkdtempSync(path.join(tmpdir(), 'phone-e2e-data-'))
  const child = spawn('npx', ['tsx', 'src/index.ts'], {
    cwd: path.join(root, 'server'),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      CONTENT_DIR: contentDir,
      DATA_DIR: dataDir,
      ADMIN_PASSWORD: password,
      GOOGLE_MAPS_API_KEY: '',
      PUBLIC_URL: `http://localhost:${port}`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const log = []
  child.stdout.on('data', (d) => log.push(String(d)))
  child.stderr.on('data', (d) => log.push(String(d)))
  const url = `http://localhost:${port}`
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error(`Server exited:\n${log.join('')}`)
    const ok = await fetch(`${url}/api/config`).then(
      (r) => r.ok,
      () => false,
    )
    if (ok) return { url, dataDir, log, stop: () => child.kill('SIGTERM') }
    await new Promise((r) => setTimeout(r, 500))
  }
  child.kill('SIGTERM')
  throw new Error(`Server did not start on ${url}:\n${log.join('')}`)
}

function connect(url) {
  return io(url, { transports: ['websocket'], forceNew: true, reconnection: false, ackTimeout: 5000 })
}

export async function connectHost(url, password) {
  const socket = connect(url)
  let snapshot = null
  const waiters = new Set()
  socket.on('admin:snapshot', (s) => {
    snapshot = s
    for (const w of waiters) w()
  })
  const auth = await socket.emitWithAck('admin:auth', { password })
  if (!auth.ok) throw new Error(`Admin login failed: ${auth.error}`)
  const token = auth.token
  const watched = await socket.emitWithAck('admin:watch', { token })
  if (!watched.ok) throw new Error(`Admin watch failed: ${watched.error}`)

  /** Resolves with the first admin snapshot for which `test` returns something truthy. */
  function until(test, ms = 15000, what = 'admin snapshot') {
    return new Promise((resolve, reject) => {
      const check = () => {
        const hit = snapshot && test(snapshot)
        if (!hit) return
        waiters.delete(check)
        clearTimeout(timer)
        resolve(hit)
      }
      const timer = setTimeout(() => {
        waiters.delete(check)
        reject(new Error(`Timed out waiting for ${what}; stage is ${snapshot && stageKey(snapshot.stage)}`))
      }, ms)
      waiters.add(check)
      check()
    })
  }
  async function command(command) {
    const ack = await socket.emitWithAck('admin:command', { token, command })
    if (!ack.ok) throw new Error(`Admin ${command.type} refused: ${ack.error}`)
  }
  return {
    until,
    command,
    get snapshot() {
      return snapshot
    },
    close: () => socket.close(),
  }
}

/** A guest with no phone screen who never answers, so no question ends early before every tap is checked. */
export async function joinHoldout(url, room, lang) {
  const socket = connect(url)
  const res = await socket.emitWithAck('player:join', { room, name: 'Holdout', lang })
  if (!res.ok) throw new Error(`Holdout guest could not join: ${res.error}`)
  return { close: () => socket.close() }
}
