import { describe, expect, it } from 'vitest'
import { EMPTY_PLAN, ROOM, SeatingPlanSchema, seatQueryLongEnough, type SeatingPlan } from './seating'
import {
  addFixture,
  addGuests,
  addTable,
  applyMove,
  arrangeTable,
  clearLayout,
  firstFreeSeat,
  nextTableName,
  placeTable,
  removeGuest,
  removeTable,
  renameTable,
  setTableSeats,
  splitNames,
  tableCount,
  updateGuest,
  type Move,
} from './seatingMoves'
import { chairPositions, clampTable, clampPoint, gridPoint, publicRoom, tablePoints } from './seatingRoom'

function counter() {
  let n = 0
  return () => `g${++n}`
}

/** Alex & Sam's two tables: Mei Lin in T1 seat 1, 王小明 in T1 seat 2, Priya unseated, T2 empty with 2 seats. */
function plan(): SeatingPlan {
  let p = addTable(EMPTY_PLAN, 't1', 10)
  p = addTable(p, 't2', 2)
  p = addGuests(p, ['Mei Lin', '王小明', 'Priya Nair'], counter())
  return must(applyMove(must(applyMove(p, toSeat('g1', 't1', 1))), toSeat('g2', 't1', 2)))
}

const toSeat = (guestId: string, tableId: string, seat: number): Move => ({ kind: 'to-seat', guestId, tableId, seat })

function must<E>(result: { ok: true; plan: SeatingPlan } | { ok: false; error: E }): SeatingPlan {
  if (!result.ok) throw new Error(`expected ok, got ${String(result.error)}`)
  return result.plan
}

const seatOf = (p: SeatingPlan, id: string) => p.guests.find((g) => g.id === id)?.seat ?? null

describe('applyMove', () => {
  it('puts an unseated guest in an empty seat', () => {
    const p = must(applyMove(plan(), toSeat('g3', 't1', 5)))
    expect(seatOf(p, 'g3')).toEqual({ tableId: 't1', number: 5 })
  })

  it('swaps when the seat is taken by someone else', () => {
    const p = must(applyMove(plan(), toSeat('g1', 't1', 2)))
    expect(seatOf(p, 'g1')).toEqual({ tableId: 't1', number: 2 })
    expect(seatOf(p, 'g2')).toEqual({ tableId: 't1', number: 1 })
  })

  it('sends the sitter to the unseated list when the mover had no seat', () => {
    const p = must(applyMove(plan(), toSeat('g3', 't1', 1)))
    expect(seatOf(p, 'g3')).toEqual({ tableId: 't1', number: 1 })
    expect(seatOf(p, 'g1')).toBeNull()
  })

  it('swaps across tables', () => {
    let p = must(applyMove(plan(), toSeat('g3', 't2', 1)))
    p = must(applyMove(p, toSeat('g1', 't2', 1)))
    expect(seatOf(p, 'g1')).toEqual({ tableId: 't2', number: 1 })
    expect(seatOf(p, 'g3')).toEqual({ tableId: 't1', number: 1 })
  })

  it('dropping on your own seat changes nothing', () => {
    const before = plan()
    expect(must(applyMove(before, toSeat('g1', 't1', 1)))).toEqual(before)
  })

  it('a table drop takes the first free seat', () => {
    const p = must(applyMove(plan(), { kind: 'to-table', guestId: 'g3', tableId: 't1' }))
    expect(seatOf(p, 'g3')).toEqual({ tableId: 't1', number: 3 })
  })

  it('a table drop on your own table keeps your seat', () => {
    const before = plan()
    expect(must(applyMove(before, { kind: 'to-table', guestId: 'g2', tableId: 't1' }))).toBe(before)
  })

  it('refuses a full table, and keeps the guest where they were', () => {
    let p = must(applyMove(plan(), { kind: 'to-table', guestId: 'g3', tableId: 't2' }))
    p = must(applyMove(p, { kind: 'to-table', guestId: 'g2', tableId: 't2' }))
    expect(tableCount(p, 't2')).toEqual({ seated: 2, seats: 2 })
    expect(firstFreeSeat(p, 't2')).toBeNull()
    expect(applyMove(p, { kind: 'to-table', guestId: 'g1', tableId: 't2' })).toEqual({
      ok: false,
      error: 'table-full',
    })
  })

  it('refuses seats and tables that do not exist', () => {
    expect(applyMove(plan(), toSeat('g3', 't2', 3))).toEqual({ ok: false, error: 'no-seat' })
    expect(applyMove(plan(), toSeat('g3', 't2', 0))).toEqual({ ok: false, error: 'no-seat' })
    expect(applyMove(plan(), toSeat('g3', 'nope', 1))).toEqual({ ok: false, error: 'no-table' })
    expect(applyMove(plan(), toSeat('ghost', 't1', 4))).toEqual({ ok: false, error: 'no-guest' })
  })

  it('unseats', () => {
    const p = must(applyMove(plan(), { kind: 'unseat', guestId: 'g1' }))
    expect(seatOf(p, 'g1')).toBeNull()
    expect(tableCount(p, 't1')).toEqual({ seated: 1, seats: 10 })
  })

  it('every result still passes the schema', () => {
    let p = plan()
    const moves: Move[] = [
      toSeat('g3', 't1', 2),
      toSeat('g2', 't2', 2),
      { kind: 'to-table', guestId: 'g1', tableId: 't2' },
      toSeat('g3', 't2', 1),
      { kind: 'unseat', guestId: 'g2' },
    ]
    for (const move of moves) {
      p = must(applyMove(p, move))
      expect(SeatingPlanSchema.safeParse(p).success).toBe(true)
    }
  })
})

describe('tables', () => {
  it('names new tables with the lowest free number', () => {
    let p = addTable(addTable(addTable(EMPTY_PLAN, 'a'), 'b'), 'c')
    expect(p.tables.map((t) => t.name)).toEqual(['Table 1', 'Table 2', 'Table 3'])
    p = removeTable(p, 'b')
    expect(nextTableName(p)).toBe('Table 2')
  })

  it('clamps seats to 2 to 16 and defaults to 10', () => {
    expect(addTable(EMPTY_PLAN, 'a').tables[0]?.seats).toBe(10)
    expect(addTable(EMPTY_PLAN, 'a', 40).tables[0]?.seats).toBe(16)
    expect(addTable(EMPTY_PLAN, 'a', 1).tables[0]?.seats).toBe(2)
  })

  it('renames, ignoring a blank name', () => {
    expect(renameTable(plan(), 't1', '  Family  ').tables[0]?.name).toBe('Family')
    expect(renameTable(plan(), 't1', '   ').tables[0]?.name).toBe('Table 1')
  })

  it('removing a table sends its guests back to the unseated list', () => {
    const p = removeTable(plan(), 't1')
    expect(p.tables.map((t) => t.id)).toEqual(['t2'])
    expect(p.guests.every((g) => g.seat === null)).toBe(true)
  })

  it('fewer seats moves guests from cut seats into free ones', () => {
    let p = must(applyMove(plan(), toSeat('g3', 't1', 9)))
    p = must(setTableSeats(p, 't1', 4))
    expect(tableCount(p, 't1')).toEqual({ seated: 3, seats: 4 })
    expect(seatOf(p, 'g3')).toEqual({ tableId: 't1', number: 3 })
    expect(SeatingPlanSchema.safeParse(p).success).toBe(true)
  })

  it('refuses fewer seats than guests already there', () => {
    const p = must(applyMove(plan(), toSeat('g3', 't1', 3)))
    expect(setTableSeats(p, 't1', 2)).toEqual({ ok: false, error: 'too-many-guests' })
    expect(setTableSeats(p, 'nope', 8)).toEqual({ ok: false, error: 'no-table' })
  })

  it('places and clears table positions', () => {
    const p = placeTable(plan(), 't1', { x: 10, y: 20 })
    expect(p.tables[0]?.at).toEqual({ x: 10, y: 20 })
    expect(clearLayout(p).tables[0]?.at).toBeUndefined()
  })
})

describe('guests', () => {
  it('splits a pasted list, dropping blanks and bullets', () => {
    expect(splitNames('Mei Lin\n\n  王小明 \r\n- Priya Nair\n2. Tan  Wei Jie\n   ')).toEqual([
      'Mei Lin',
      '王小明',
      'Priya Nair',
      'Tan Wei Jie',
    ])
  })

  it('adds guests unseated with fresh ids', () => {
    const p = addGuests(EMPTY_PLAN, ['A', ' ', 'B'], counter())
    expect(p.guests).toEqual([
      { id: 'g1', name: 'A', seat: null },
      { id: 'g2', name: 'B', seat: null },
    ])
  })

  it('edits name and note, and removes', () => {
    let p = updateGuest(plan(), 'g1', { name: 'Mei Lin Tan', note: ' vegetarian ' })
    expect(p.guests[0]).toMatchObject({ name: 'Mei Lin Tan', note: 'vegetarian' })
    p = updateGuest(p, 'g1', { name: '', note: '' })
    expect(p.guests[0]?.name).toBe('Mei Lin Tan')
    p = removeGuest(p, 'g1')
    expect(p.guests.map((g) => g.id)).toEqual(['g2', 'g3'])
  })
})

describe('SeatingPlanSchema', () => {
  it('accepts a good plan and fills defaults', () => {
    const parsed = SeatingPlanSchema.parse({
      tables: [{ id: 't1', name: 'Table 1' }],
      guests: [{ id: 'g1', name: 'Mei Lin' }],
    })
    expect(parsed).toEqual({
      tables: [{ id: 't1', name: 'Table 1', seats: 10 }],
      guests: [{ id: 'g1', name: 'Mei Lin', seat: null }],
      fixtures: [],
    })
  })

  const base = { tables: [{ id: 't1', name: 'T', seats: 2 }], fixtures: [] }
  it.each([
    ['a seat past the table size', [{ id: 'g1', name: 'A', seat: { tableId: 't1', number: 3 } }]],
    ['a missing table', [{ id: 'g1', name: 'A', seat: { tableId: 'tx', number: 1 } }]],
    [
      'two guests in one seat',
      [
        { id: 'g1', name: 'A', seat: { tableId: 't1', number: 1 } },
        { id: 'g2', name: 'B', seat: { tableId: 't1', number: 1 } },
      ],
    ],
    [
      'duplicate guest ids',
      [
        { id: 'g1', name: 'A', seat: null },
        { id: 'g1', name: 'B', seat: null },
      ],
    ],
    ['a blank name', [{ id: 'g1', name: '  ', seat: null }]],
  ])('rejects %s', (_label, guests) => {
    expect(SeatingPlanSchema.safeParse({ ...base, guests }).success).toBe(false)
  })

  it('rejects table sizes outside 2 to 16', () => {
    for (const seats of [1, 17, 2.5])
      expect(SeatingPlanSchema.safeParse({ tables: [{ id: 't', name: 'T', seats }], guests: [] }).success).toBe(false)
  })
})

describe('seatQueryLongEnough', () => {
  it('needs three letters, or one Chinese character', () => {
    expect(seatQueryLongEnough('Me')).toBe(false)
    expect(seatQueryLongEnough('M. e')).toBe(false)
    expect(seatQueryLongEnough('Mei')).toBe(true)
    expect(seatQueryLongEnough('明')).toBe(true)
  })
})

describe('room', () => {
  it('lays unplaced tables on a grid inside the room, each in its own spot', () => {
    const points = Array.from({ length: 12 }, (_, i) => gridPoint(i, 12))
    expect(new Set(points.map((p) => `${p.x},${p.y}`)).size).toBe(12)
    for (const p of points) expect(clampPoint(p)).toEqual(p)
  })

  it('keeps a placed table where it was put', () => {
    const p = placeTable(plan(), 't2', { x: 50, y: 10 })
    expect(tablePoints(p.tables).get('t2')).toEqual({ x: 50, y: 10 })
  })

  it('clamps to the room', () => {
    expect(clampPoint({ x: -3, y: 999 })).toEqual({ x: 0, y: ROOM.height })
  })

  it('the public room has table names and places, and no guests', () => {
    const room = publicRoom(addFixture(plan(), 'f1', 'Stage', { x: 50, y: 5 }))
    expect(room.fixtures).toEqual([{ label: 'Stage', at: { x: 50, y: 5 } }])
    expect(room.tables.map((t) => t.name)).toEqual(['Table 1', 'Table 2'])
    expect(JSON.stringify(room)).not.toContain('Mei Lin')
  })
})

describe('mixed floor plans', () => {
  it('keeps assignments through shape changes, rotation and a saved plan round trip', () => {
    const original = plan()
    const rectangular = arrangeTable(original, 't1', { shape: 'rectangle' })
    const turned = arrangeTable(placeTable(rectangular, 't1', { x: 46, y: 38 }), 't1', { rotation: -15 })
    const saved = SeatingPlanSchema.parse(JSON.parse(JSON.stringify(turned)))
    expect(saved.guests).toEqual(original.guests)
    expect(publicRoom(saved).tables[0]).toMatchObject({
      shape: 'rectangle',
      rotation: 345,
      at: { x: 46, y: 38 },
      seats: 10,
    })
    expect(clearLayout(saved).tables[0]).toEqual(rectangular.tables[0])
    expect(arrangeTable(saved, 't1', { rotation: 375 }).tables[0].rotation).toBe(15)
  })
  it('keeps old round tables pointing up and rejects invalid angles or shapes', () => {
    const t = { id: 'a', name: 'A', seats: 10 }
    const old = SeatingPlanSchema.parse({ ...EMPTY_PLAN, tables: [t] })
    expect(chairPositions(old.tables[0])[0]).toMatchObject({ x: 0, y: -6.8 })
    for (const invalid of [{ shape: 'triangle' }, { rotation: -15 }, { rotation: 360 }, { rotation: 1.5 }]) {
      expect(SeatingPlanSchema.safeParse({ ...EMPTY_PLAN, tables: [{ ...t, ...invalid }] }).success).toBe(false)
    }
  })
  it('keeps each numbered chair distinct and inside the room at every supported capacity', () => {
    for (const shape of ['round', 'rectangle'] as const)
      for (let seats = 2; seats <= 16; seats++)
        for (const rotation of [0, 37, 90, 135, 180, 270, 359]) {
          const t = { shape, seats, rotation }
          const offsets = chairPositions(t)
          expect(offsets).toHaveLength(seats)
          expect(new Set(offsets.map((p) => JSON.stringify(p))).size).toBe(seats)
          const at = clampTable(t, { x: -50, y: 900 })
          expect(offsets.every((p) => at.x + p.x >= 1.6 - 1e-8 && at.y + p.y <= ROOM.height - 1.6 + 1e-8)).toBe(true)
        }
  })
  it('turns the chairs clockwise with the tabletop', () => {
    const table = { shape: 'rectangle', seats: 9 } as const
    const before = chairPositions(table)
    chairPositions({ ...table, rotation: 90 }).forEach((p, i) => {
      expect(p.x).toBeCloseTo(-before[i].y)
      expect(p.y).toBeCloseTo(before[i].x)
    })
  })
})
