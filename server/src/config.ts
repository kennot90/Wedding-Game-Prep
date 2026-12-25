import { existsSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import {
  MAX_HOST_PASSWORD_LENGTH,
  MIN_HOST_PASSWORD_LENGTH,
  RoomCodeSchema,
  type MapConfig,
} from '../../shared/protocol'

const ROOT = path.resolve(import.meta.dirname, '../..')

// Local secrets (admin password, Google Maps key) live in a gitignored .env at the repo root.
const ENV_FILE = path.join(ROOT, '.env')
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE)

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3001),
  /** The address guests type or scan, used for the QR code. */
  PUBLIC_URL: z.string().url().default('http://localhost:5173'),
  ADMIN_PASSWORD: z.string().optional(),
  LAPTOP_ONLY: z.enum(['1']).optional(),
  RENDER_EXTERNAL_URL: z.string().optional(),
  ROOM_CODE: RoomCodeSchema.default('1234'),
  /** The host's content: quiz.json, media/, event.json, slideshow/. Not served directly. */
  CONTENT_DIR: z.string().default(path.join(ROOT, 'content')),
  /** Runtime state: game snapshot, resized slideshow photos. Gitignored. */
  DATA_DIR: z.string().default(path.join(ROOT, 'data')),
  /** Google Maps for guests and the quiz editor. Without a key the game uses OpenStreetMap. */
  // An empty line in .env (KEY=) means "not set", same as leaving the line out.
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  GOOGLE_MAP_ID: z
    .string()
    .optional()
    .transform((id) => id || 'DEMO_MAP_ID'),
})

export type Config = {
  production: boolean
  port: number
  publicUrl: string
  adminPassword: string
  roomCode: z.infer<typeof RoomCodeSchema>
  contentDir: string
  dataDir: string
  map: MapConfig
  clientDist: string
}

function hostPassword(env: z.infer<typeof EnvSchema>): string {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(env.PUBLIC_URL).hostname)
  const rehearsal = local && !env.RENDER_EXTERNAL_URL && (env.NODE_ENV !== 'production' || env.LAPTOP_ONLY === '1')
  const password = env.ADMIN_PASSWORD ?? (rehearsal ? 'wedding' : '')
  if (rehearsal && password === 'wedding') return password

  if (Array.from(password.trim()).length < MIN_HOST_PASSWORD_LENGTH || password.length > MAX_HOST_PASSWORD_LENGTH) {
    throw new Error(
      `Choose a private host password of ${MIN_HOST_PASSWORD_LENGTH} to ${MAX_HOST_PASSWORD_LENGTH} characters. ` +
        'Set ADMIN_PASSWORD in .env or Render, or HOST_PASSWORD in wifi.env for private Wi-Fi. ' +
        'Save and rerun setup before inviting guests.',
    )
  }
  return password
}

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const e = EnvSchema.parse(env)
  return {
    production: e.NODE_ENV === 'production',
    port: e.PORT,
    publicUrl: e.PUBLIC_URL.replace(/\/$/, ''),
    adminPassword: hostPassword(e),
    roomCode: e.ROOM_CODE,
    // Absolute, so a relative folder in .env (DATA_DIR=./data) means the same thing wherever files are sent from.
    contentDir: path.resolve(e.CONTENT_DIR),
    dataDir: path.resolve(e.DATA_DIR),
    map: e.GOOGLE_MAPS_API_KEY
      ? { provider: 'google', apiKey: e.GOOGLE_MAPS_API_KEY, mapId: e.GOOGLE_MAP_ID }
      : { provider: 'osm' },
    clientDist: path.join(ROOT, 'client', 'dist'),
  }
}
