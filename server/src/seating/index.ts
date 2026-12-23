import express, { Router, type NextFunction, type Request, type Response } from 'express'
import {
  SEAT_QUERY_MAX,
  SeatingPlanSchema,
  seatQueryLongEnough,
  type SavedPlan,
  type SeatingPlan,
  type SeatingRefusal,
  type SeatLookup,
} from '../../../shared/seating'
import { publicRoom } from '../../../shared/seatingRoom'
import type { AdminAuth } from '../auth'
import type { Config } from '../config'
import { clientKey, createRateLimiter, type RateLimit } from './rateLimit'
import { findGuests, normalizeName } from './search'
import { loadPlan, planVersion, savePlan, seatingFile } from './store'

// Seating: the couple's planner on /admin and the guests' "find my seat" page.
//   GET /api/admin/seating   → SavedPlan
//   PUT /api/admin/seating   SeatingPlan → SavedPlan   (409 when If-Match is sent and the saved plan changed since)
//   GET /api/seat?q=         → SeatLookup   public, rate-limited, only ever a few matches for the typed name

export interface SeatingDeps {
  config: Pick<Config, 'dataDir'>
  auth: AdminAuth
  seatLimit?: RateLimit
  now?: () => number
}

export function createSeatingRouter({
  config,
  auth,
  // Generous: guests at the venue share one Wi-Fi address, and results follow their typing.
  seatLimit = { max: 300, windowMs: 60_000 },
  now = Date.now,
}: SeatingDeps): Router {
  const router = Router()
  const file = seatingFile(config.dataDir)
  const limiter = createRateLimiter(seatLimit)
  // Read once on first use rather than at startup, so a damaged file breaks seating only, not the game.
  let cached: SeatingPlan | null = null
  const current = () => (cached ??= loadPlan(file))
  const refuse = (res: Response, status: number, body: SeatingRefusal) => res.status(status).json(body)
  const saved = (plan: SeatingPlan): SavedPlan => ({ ok: true, plan, version: planVersion(plan) })

  router.use('/api/admin/seating', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store')
    if (auth.verify(req.header('x-admin-token'))) return next()
    refuse(res, 401, { ok: false, error: 'unauthorized' })
  })

  router.get('/api/admin/seating', (_req, res) => {
    res.json(saved(current()))
  })

  router.put('/api/admin/seating', express.json({ limit: '1mb' }), (req, res) => {
    const parsed = SeatingPlanSchema.safeParse(req.body)
    if (!parsed.success)
      return refuse(res, 400, {
        ok: false,
        error: 'invalid-plan',
        issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      })
    // Two devices planning at once: a save from the older copy would silently undo the other one's moves.
    const basedOn = req.header('if-match')
    if (basedOn !== undefined && basedOn !== planVersion(current()))
      return refuse(res, 409, { ok: false, error: 'changed-elsewhere' })
    savePlan(file, parsed.data)
    cached = parsed.data
    res.json(saved(parsed.data))
  })

  router.get('/api/seat', (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
    if (q.length > SEAT_QUERY_MAX || !seatQueryLongEnough(normalizeName(q)))
      return refuse(res, 400, { ok: false, error: 'bad-query' })
    if (!limiter.take(clientKey(req), now())) return refuse(res, 429, { ok: false, error: 'rate-limited' })
    res.json(lookup(current(), q))
  })

  router.use(['/api/admin/seating', '/api/seat'], (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const type = typeof err === 'object' && err !== null && 'type' in err ? String(err.type) : ''
    if (type === 'entity.too.large') return refuse(res, 413, { ok: false, error: 'too-large' })
    if (type.startsWith('entity.')) return refuse(res, 400, { ok: false, error: 'invalid' })
    console.error('seating failed', err)
    refuse(res, 500, { ok: false, error: 'server' })
  })

  return router
}

/** Only the matched guests' names and seats leave the server: no notes, no ids, nobody else. */
export function lookup(plan: SeatingPlan, query: string): SeatLookup {
  if (plan.guests.length === 0) return { kind: 'not-ready' }
  const search = findGuests(plan.guests, query)
  if (search.kind !== 'found') return search
  const tables = new Map(plan.tables.map((t) => [t.id, t]))
  const matches = search.guests.map((guest) => {
    const table = guest.seat ? tables.get(guest.seat.tableId) : undefined
    return {
      name: guest.name,
      table: table ? { id: table.id, name: table.name } : null,
      seat: table && guest.seat ? guest.seat.number : null,
    }
  })
  return { kind: 'found', matches, room: publicRoom(plan) }
}
