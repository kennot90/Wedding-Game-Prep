import { clampTable } from './seatingRoom'
import {
  FIXTURE_LABEL_MAX,
  NAME_MAX,
  NOTE_MAX,
  SEATS_DEFAULT,
  SEATS_MAX,
  SEATS_MIN,
  TABLE_NAME_MAX,
  type Guest,
  type Point,
  type SeatingPlan,
  type Table,
  type TableShape,
} from './seating'

// Every change to a seating plan, as pure functions: the planner applies them, the tests pin them down.

export type Move =
  | { kind: 'to-seat'; guestId: string; tableId: string; seat: number }
  /** Onto a table without picking a seat: the first free one. */
  | { kind: 'to-table'; guestId: string; tableId: string }
  | { kind: 'unseat'; guestId: string }

export type MoveError = 'no-guest' | 'no-table' | 'no-seat' | 'table-full'
export type Result<E> = { ok: true; plan: SeatingPlan } | { ok: false; error: E }

export const findTable = (plan: SeatingPlan, tableId: string): Table | undefined =>
  plan.tables.find((t) => t.id === tableId)

export const guestsAt = (plan: SeatingPlan, tableId: string): Guest[] =>
  plan.guests.filter((g) => g.seat?.tableId === tableId)

export const guestInSeat = (plan: SeatingPlan, tableId: string, seat: number): Guest | undefined =>
  plan.guests.find((g) => g.seat?.tableId === tableId && g.seat.number === seat)

export function tableCount(plan: SeatingPlan, tableId: string): { seated: number; seats: number } {
  return { seated: guestsAt(plan, tableId).length, seats: findTable(plan, tableId)?.seats ?? 0 }
}

export function firstFreeSeat(plan: SeatingPlan, tableId: string): number | null {
  const table = findTable(plan, tableId)
  if (!table) return null
  const taken = new Set(guestsAt(plan, tableId).map((g) => g.seat?.number))
  for (let n = 1; n <= table.seats; n++) if (!taken.has(n)) return n
  return null
}

const withGuests = (plan: SeatingPlan, change: (g: Guest) => Guest): SeatingPlan => ({
  ...plan,
  guests: plan.guests.map(change),
})

export function applyMove(plan: SeatingPlan, move: Move): Result<MoveError> {
  const mover = plan.guests.find((g) => g.id === move.guestId)
  if (!mover) return { ok: false, error: 'no-guest' }
  switch (move.kind) {
    case 'unseat':
      return { ok: true, plan: withGuests(plan, (g) => (g.id === mover.id ? { ...g, seat: null } : g)) }
    case 'to-table': {
      if (!findTable(plan, move.tableId)) return { ok: false, error: 'no-table' }
      if (mover.seat?.tableId === move.tableId) return { ok: true, plan }
      const seat = firstFreeSeat(plan, move.tableId)
      if (seat === null) return { ok: false, error: 'table-full' }
      return applyMove(plan, { kind: 'to-seat', guestId: mover.id, tableId: move.tableId, seat })
    }
    case 'to-seat': {
      const table = findTable(plan, move.tableId)
      if (!table) return { ok: false, error: 'no-table' }
      if (move.seat < 1 || move.seat > table.seats) return { ok: false, error: 'no-seat' }
      const target = { tableId: move.tableId, number: move.seat }
      const sitter = guestInSeat(plan, move.tableId, move.seat)
      // A taken seat swaps: whoever sat there takes the mover's old seat, or the unseated list.
      return {
        ok: true,
        plan: withGuests(plan, (g) => {
          if (g.id === mover.id) return { ...g, seat: target }
          if (sitter && g.id === sitter.id) return { ...g, seat: mover.seat }
          return g
        }),
      }
    }
    default: {
      const _exhaustive: never = move
      return _exhaustive
    }
  }
}

// ---------- Guests ----------

const cleanName = (text: string, max: number) => text.trim().replace(/\s+/g, ' ').slice(0, max)

/** A pasted list: one name per line. Blank lines and list bullets are dropped. */
export function splitNames(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => cleanName(line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''), NAME_MAX))
    .filter((name) => name !== '')
}

export function addGuests(plan: SeatingPlan, names: string[], newId: () => string): SeatingPlan {
  const added = names
    .map((name) => cleanName(name, NAME_MAX))
    .filter((name) => name !== '')
    .map((name): Guest => ({ id: newId(), name, seat: null }))
  return { ...plan, guests: [...plan.guests, ...added] }
}

export function updateGuest(plan: SeatingPlan, guestId: string, edit: { name: string; note: string }): SeatingPlan {
  const name = cleanName(edit.name, NAME_MAX)
  if (name === '') return plan
  const note = edit.note.trim().slice(0, NOTE_MAX)
  return withGuests(plan, (g) => (g.id === guestId ? { ...g, name, note: note === '' ? undefined : note } : g))
}

export const removeGuest = (plan: SeatingPlan, guestId: string): SeatingPlan => ({
  ...plan,
  guests: plan.guests.filter((g) => g.id !== guestId),
})

// ---------- Tables ----------

/** "Table N" with the lowest N not already taken, so a removed table's number is reused. */
export function nextTableName(plan: SeatingPlan): string {
  const used = new Set(plan.tables.map((t) => t.name))
  let n = 1
  while (used.has(`Table ${n}`)) n++
  return `Table ${n}`
}

export function addTable(
  plan: SeatingPlan,
  id: string,
  seats: number = SEATS_DEFAULT,
  shape: TableShape = 'round',
): SeatingPlan {
  const table: Table = { id, name: nextTableName(plan), seats: clampSeats(seats), shape }
  return { ...plan, tables: [...plan.tables, table] }
}

const clampSeats = (seats: number) => Math.min(SEATS_MAX, Math.max(SEATS_MIN, Math.round(seats)))

const withTable = (plan: SeatingPlan, tableId: string, change: (t: Table) => Table): SeatingPlan => ({
  ...plan,
  tables: plan.tables.map((t) => (t.id === tableId ? change(t) : t)),
})

export function renameTable(plan: SeatingPlan, tableId: string, name: string): SeatingPlan {
  const clean = cleanName(name, TABLE_NAME_MAX)
  return clean === '' ? plan : withTable(plan, tableId, (t) => ({ ...t, name: clean }))
}

/**
 * Fewer seats keeps everyone at the table: guests in seats past the new count move to the lowest free seats.
 * Refused when more guests sit there than the new count.
 */
export function setTableSeats(
  plan: SeatingPlan,
  tableId: string,
  requested: number,
): Result<'no-table' | 'too-many-guests'> {
  if (!findTable(plan, tableId)) return { ok: false, error: 'no-table' }
  const seats = clampSeats(requested)
  const seated = guestsAt(plan, tableId)
  if (seated.length > seats) return { ok: false, error: 'too-many-guests' }
  const kept = new Set(seated.flatMap((g) => (g.seat && g.seat.number <= seats ? [g.seat.number] : [])))
  const free = Array.from({ length: seats }, (_, i) => i + 1).filter((n) => !kept.has(n))
  const resized = withTable(plan, tableId, (t) => ({ ...t, seats }))
  return {
    ok: true,
    plan: withGuests(resized, (g) => {
      if (g.seat?.tableId !== tableId || g.seat.number <= seats) return g
      const number = free.shift()
      return number === undefined ? { ...g, seat: null } : { ...g, seat: { tableId, number } }
    }),
  }
}

/** The table's guests go back to the unseated list. */
export function removeTable(plan: SeatingPlan, tableId: string): SeatingPlan {
  const unseated = withGuests(plan, (g) => (g.seat?.tableId === tableId ? { ...g, seat: null } : g))
  return { ...unseated, tables: unseated.tables.filter((t) => t.id !== tableId) }
}

export const placeTable = (plan: SeatingPlan, tableId: string, at: Point): SeatingPlan =>
  withTable(plan, tableId, (t) => ({ ...t, at: clampTable(t, at) }))

export type TableChange = { shape: TableShape } | { rotation: number }
export function arrangeTable(plan: SeatingPlan, tableId: string, change: TableChange): SeatingPlan {
  return withTable(plan, tableId, (table) => {
    const next = { ...table, ...change }
    if (next.rotation !== undefined) next.rotation = ((Math.round(next.rotation) % 360) + 360) % 360
    if (next.at) next.at = clampTable(next, next.at)
    return next
  })
}

/** Back to the automatic grid. */
export const clearLayout = (plan: SeatingPlan): SeatingPlan => ({
  ...plan,
  tables: plan.tables.map(({ at: _at, rotation: _rotation, ...table }) => table),
})

// ---------- Fixtures (stage, entrance) ----------

export function addFixture(plan: SeatingPlan, id: string, label: string, at: Point): SeatingPlan {
  const clean = cleanName(label, FIXTURE_LABEL_MAX)
  return clean === '' ? plan : { ...plan, fixtures: [...plan.fixtures, { id, label: clean, at }] }
}

export const placeFixture = (plan: SeatingPlan, fixtureId: string, at: Point): SeatingPlan => ({
  ...plan,
  fixtures: plan.fixtures.map((f) => (f.id === fixtureId ? { ...f, at } : f)),
})

export const removeFixture = (plan: SeatingPlan, fixtureId: string): SeatingPlan => ({
  ...plan,
  fixtures: plan.fixtures.filter((f) => f.id !== fixtureId),
})
