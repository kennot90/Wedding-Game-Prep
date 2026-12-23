import type { SeatingPlan } from '../../../../../shared/seating'
import { addGuests, applyMove, findTable, guestInSeat, updateGuest } from '../../../../../shared/seatingMoves'

// Guest list as CSV: name, table, seat, note. Export for the venue and spreadsheets; import to start a plan.

const HEADER = ['Name', 'Table', 'Seat', 'Note']

function cell(value: string): string {
  // A leading = + - @ makes spreadsheets run the cell as a formula.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function planToCsv(plan: SeatingPlan): string {
  const rows = plan.guests.map((g) => {
    const table = g.seat ? findTable(plan, g.seat.tableId) : undefined
    return [g.name, table?.name ?? '', table && g.seat ? String(g.seat.number) : '', g.note ?? '']
  })
  return [HEADER, ...rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}

/** RFC 4180-ish: quoted cells with "" escapes and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  const src = text.replace(/^﻿/, '')
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        value += '"'
        i++
      } else if (ch === '"') quoted = false
      else value += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(value)
      value = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(value)
      rows.push(row)
      row = []
      value = ''
    } else value += ch
  }
  if (value !== '' || row.length > 0) rows.push([...row, value])
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

export type CsvImport = { plan: SeatingPlan; added: number; seated: number; unplaced: number }

/**
 * Adds every row as a guest. A Table cell naming an existing table seats them there (at the Seat number when
 * it is free, else the first free seat). Rows that cannot be seated stay unseated and are counted.
 */
export function importCsv(plan: SeatingPlan, text: string, newId: () => string): CsvImport {
  const rows = parseCsv(text)
  const first = rows[0]?.map((c) => c.trim().toLowerCase())
  const body = first?.[0] === 'name' ? rows.slice(1) : rows
  let next = plan
  let added = 0
  let seated = 0
  let unplaced = 0
  for (const [name = '', tableName = '', seatText = '', note = ''] of body) {
    const before = next.guests.length
    next = addGuests(next, [name], newId)
    const guest = next.guests[before]
    if (!guest) continue
    added++
    if (note.trim()) next = updateGuest(next, guest.id, { name: guest.name, note })
    if (!tableName.trim()) continue
    const table = next.tables.find((t) => t.name.toLowerCase() === tableName.trim().toLowerCase())
    if (!table) {
      unplaced++
      continue
    }
    const seat = Number.parseInt(seatText, 10)
    const bySeat =
      Number.isInteger(seat) && !guestInSeat(next, table.id, seat)
        ? applyMove(next, { kind: 'to-seat', guestId: guest.id, tableId: table.id, seat })
        : null
    const moved = bySeat?.ok ? bySeat : applyMove(next, { kind: 'to-table', guestId: guest.id, tableId: table.id })
    if (moved.ok) {
      next = moved.plan
      seated++
    } else unplaced++
  }
  return { plan: next, added, seated, unplaced }
}
