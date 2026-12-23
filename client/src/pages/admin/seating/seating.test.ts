import { describe, expect, it } from 'vitest'
import { EMPTY_PLAN, SeatingPlanSchema } from '../../../../../shared/seating'
import { addTable, renameTable } from '../../../../../shared/seatingMoves'
import { importCsv, parseCsv, planToCsv } from './csv'
import { dropMove, initials, nameMatches } from './dnd'

function counter() {
  let n = 0
  return () => `g${++n}`
}

describe('dropMove', () => {
  const guest = { type: 'guest', guestId: 'g1' }
  it('turns each drop target into a move', () => {
    expect(dropMove(guest, { type: 'seat', tableId: 't1', seat: 3 })).toEqual({
      kind: 'to-seat',
      guestId: 'g1',
      tableId: 't1',
      seat: 3,
    })
    expect(dropMove(guest, { type: 'table', tableId: 't1' })).toEqual({
      kind: 'to-table',
      guestId: 'g1',
      tableId: 't1',
    })
    expect(dropMove(guest, { type: 'unseated' })).toEqual({ kind: 'unseat', guestId: 'g1' })
  })

  it('ignores anything that is not a guest dropped on a target', () => {
    expect(dropMove({ type: 'table-pin', tableId: 't1' }, { type: 'unseated' })).toBeNull()
    expect(dropMove(guest, undefined)).toBeNull()
    expect(dropMove(guest, { type: 'seat', tableId: 't1' })).toBeNull()
  })
})

describe('labels and search', () => {
  it('shortens names for a seat circle', () => {
    expect(initials('Mei Lin')).toBe('ML')
    expect(initials('王小明')).toBe('小明')
    expect(initials('josé ng tan')).toBe('JN')
  })

  it('matches case- and accent-blind', () => {
    expect(nameMatches('José Ng', 'jose')).toBe(true)
    expect(nameMatches('王小明', '小明')).toBe(true)
    expect(nameMatches('Mei Lin', '')).toBe(false)
  })
})

describe('CSV', () => {
  it('round-trips names, tables, seats and notes, quoting where needed', () => {
    let plan = renameTable(addTable(EMPTY_PLAN, 't1', 10), 't1', 'Family, close')
    const imported = importCsv(
      plan,
      'Name,Table,Seat,Note\r\nMei Lin,"Family, close",3,"says ""hi"""\n王小明,,,\n',
      counter(),
    )
    expect(imported).toMatchObject({ added: 2, seated: 1, unplaced: 0 })
    plan = imported.plan
    expect(SeatingPlanSchema.safeParse(plan).success).toBe(true)
    const csv = planToCsv(plan)
    expect(csv).toBe('Name,Table,Seat,Note\r\nMei Lin,"Family, close",3,"says ""hi"""\r\n王小明,,,\r\n')
    expect(parseCsv(csv)).toEqual([
      ['Name', 'Table', 'Seat', 'Note'],
      ['Mei Lin', 'Family, close', '3', 'says "hi"'],
      ['王小明', '', '', ''],
    ])
  })

  it('takes the first free seat when the named seat is taken or missing, and counts unknown tables', () => {
    const plan = addTable(EMPTY_PLAN, 't1', 2)
    const result = importCsv(plan, 'A,Table 1,1\nB,table 1,1\nC,Table 1,\nD,Table 9,1\n', counter())
    expect(result).toMatchObject({ added: 4, seated: 2, unplaced: 2 })
    expect(result.plan.guests.map((g) => g.seat?.number ?? null)).toEqual([1, 2, null, null])
  })

  it('defuses spreadsheet formulas on export', () => {
    const plan = importCsv(EMPTY_PLAN, '=1+2\n"@cmd, x"\n', counter()).plan
    expect(planToCsv(plan).split('\r\n').slice(1, 3)).toEqual([`'=1+2,,,`, `"'@cmd, x",,,`])
  })
})
