import { z } from 'zod'

// Guests keep their numbered seats as tables move, rotate or change shape.
// The whole plan is admin only. Guests only ever get their own matches for a typed name.

export const SEATS_MIN = 2
export const SEATS_MAX = 16
export const SEATS_DEFAULT = 10
export const NAME_MAX = 80
export const NOTE_MAX = 200
export const TABLE_NAME_MAX = 40
export const FIXTURE_LABEL_MAX = 30

/** The floor plan's coordinate space. Points are the centre of a table or fixture. */
export const ROOM = { width: 100, height: 70 } as const

const IdSchema = z.string().min(1).max(64)

export const PointSchema = z.object({
  x: z.number().min(0).max(ROOM.width),
  y: z.number().min(0).max(ROOM.height),
})
export type Point = z.infer<typeof PointSchema>

export const TableShapeSchema = z.enum(['round', 'rectangle'])
export type TableShape = z.infer<typeof TableShapeSchema>
export const TableSchema = z.object({
  // Plans saved before shape and rotation were introduced are round and face 0°.
  shape: TableShapeSchema.optional(),
  rotation: z.number().int().min(0).max(359).optional(),
  id: IdSchema,
  name: z.string().trim().min(1).max(TABLE_NAME_MAX),
  seats: z.number().int().min(SEATS_MIN).max(SEATS_MAX).default(SEATS_DEFAULT),
  /** Where the table stands on the floor plan. Unplaced tables fall into a grid (see roomLayout). */
  at: PointSchema.optional(),
})
export type Table = z.infer<typeof TableSchema>

export const SeatSchema = z.object({
  tableId: IdSchema,
  number: z.number().int().min(1).max(SEATS_MAX),
})
export type Seat = z.infer<typeof SeatSchema>

export const GuestSchema = z.object({
  id: IdSchema,
  name: z.string().trim().min(1).max(NAME_MAX),
  /** null while the guest is still on the unseated list. */
  seat: SeatSchema.nullable().default(null),
  /** The couple's own note (diet, wheelchair, plus-one). Never sent to guests. */
  note: z.string().trim().max(NOTE_MAX).optional(),
})
export type Guest = z.infer<typeof GuestSchema>

/** Something fixed in the room that helps guests find their way: the stage, the entrance, the bar. */
export const FixtureSchema = z.object({
  id: IdSchema,
  label: z.string().trim().min(1).max(FIXTURE_LABEL_MAX),
  at: PointSchema,
})
export type Fixture = z.infer<typeof FixtureSchema>

export const SeatingPlanSchema = z
  .object({
    tables: z.array(TableSchema).max(200),
    guests: z.array(GuestSchema).max(2000),
    fixtures: z.array(FixtureSchema).max(30).default([]),
  })
  .superRefine((plan, ctx) => {
    for (const problem of planProblems(plan)) ctx.addIssue({ code: z.ZodIssueCode.custom, ...problem })
  })
export type SeatingPlan = z.infer<typeof SeatingPlanSchema>
export type SeatingPlanInput = z.input<typeof SeatingPlanSchema>

export const EMPTY_PLAN: SeatingPlan = { tables: [], guests: [], fixtures: [] }

type Problem = { path: (string | number)[]; message: string }

/** What the per-field rules cannot see: ids, and every seated guest in a real, unshared seat. */
export function planProblems(plan: Pick<SeatingPlan, 'tables' | 'guests' | 'fixtures'>): Problem[] {
  const problems: Problem[] = []
  const duplicates = (ids: string[], key: string) =>
    ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i) problems.push({ path: [key, i, 'id'], message: `Duplicate id ${id}` })
    })
  duplicates(
    plan.tables.map((t) => t.id),
    'tables',
  )
  duplicates(
    plan.guests.map((g) => g.id),
    'guests',
  )
  duplicates(
    plan.fixtures.map((f) => f.id),
    'fixtures',
  )

  const seatsOf = new Map(plan.tables.map((t) => [t.id, t.seats]))
  const taken = new Set<string>()
  plan.guests.forEach((guest, i) => {
    if (!guest.seat) return
    const seats = seatsOf.get(guest.seat.tableId)
    const path = ['guests', i, 'seat']
    if (seats === undefined) return void problems.push({ path, message: 'Seat at a table that does not exist' })
    if (guest.seat.number > seats) return void problems.push({ path, message: `Seat ${guest.seat.number} of ${seats}` })
    const key = `${guest.seat.tableId}#${guest.seat.number}`
    if (taken.has(key)) problems.push({ path, message: 'Two guests in one seat' })
    taken.add(key)
  })
  return problems
}

// ---------- GET /api/seat?q= (public) ----------

export const SEAT_QUERY_MIN = 3
export const SEAT_QUERY_MAX = 60
export const SEAT_MATCHES_MAX = 5

/**
 * Long enough to search: one Chinese character (a single 字 can be a whole given name), or SEAT_QUERY_MIN
 * letters or digits otherwise. Shared so the phone and the server agree.
 */
export function seatQueryLongEnough(query: string): boolean {
  if (/\p{Script=Han}/u.test(query)) return true
  return [...query.replace(/[^\p{L}\p{N}]/gu, '')].length >= SEAT_QUERY_MIN
}

/** The room as guests see it: table names and places, never who sits where. */
export const PublicRoomSchema = z.object({
  tables: z.array(
    TableSchema.pick({ id: true, name: true, shape: true, seats: true, rotation: true }).extend({ at: PointSchema }),
  ),
  fixtures: z.array(z.object({ label: z.string(), at: PointSchema })),
})
export type PublicRoom = z.infer<typeof PublicRoomSchema>

export const SeatMatchSchema = z.object({
  name: z.string(),
  /** null: on the guest list but not given a table yet. */
  table: z.object({ id: IdSchema, name: z.string() }).nullable(),
  seat: z.number().int().nullable(),
})
export type SeatMatch = z.infer<typeof SeatMatchSchema>

export const SeatLookupSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('found'),
    matches: z.array(SeatMatchSchema).min(1).max(SEAT_MATCHES_MAX),
    room: PublicRoomSchema,
  }),
  z.object({ kind: z.literal('none') }),
  /** More than SEAT_MATCHES_MAX people match, so the guest should type more of their name. */
  z.object({ kind: z.literal('too-many') }),
  /** The couple has not added anyone yet. */
  z.object({ kind: z.literal('not-ready') }),
])
export type SeatLookup = z.infer<typeof SeatLookupSchema>

// ---------- /api/admin/seating (admin only) ----------

/** GET, and a successful PUT. `version` goes back as If-Match on the next save. */
export const SavedPlanSchema = z.object({ ok: z.literal(true), plan: SeatingPlanSchema, version: z.string().min(1) })
export type SavedPlan = z.infer<typeof SavedPlanSchema>

export const SEATING_ERRORS = [
  'unauthorized',
  'invalid-plan',
  'changed-elsewhere',
  'too-large',
  'invalid',
  'bad-query',
  'rate-limited',
  'server',
] as const
export const SeatingRefusalSchema = z.object({
  ok: z.literal(false),
  error: z.enum(SEATING_ERRORS),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
})
export type SeatingRefusal = z.infer<typeof SeatingRefusalSchema>
