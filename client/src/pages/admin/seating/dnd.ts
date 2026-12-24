import { z } from 'zod'
import type { Move } from '../../../../../shared/seatingMoves'

// What the planner's draggables and drop targets carry. dnd-kit hands this back untyped, so it is parsed here.

export const GuestDragSchema = z.object({ type: z.literal('guest'), guestId: z.string() })
export type GuestDrag = z.infer<typeof GuestDragSchema>

export const DropSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('seat'), tableId: z.string(), seat: z.number().int() }),
  z.object({ type: z.literal('table'), tableId: z.string() }),
  z.object({ type: z.literal('unseated') }),
])
export type Drop = z.infer<typeof DropSchema>

/** What dropping a guest here means, or null when the drag or the target is not a guest move. */
export function dropMove(drag: unknown, drop: unknown): Move | null {
  const guest = GuestDragSchema.safeParse(drag)
  const target = DropSchema.safeParse(drop)
  if (!guest.success || !target.success) return null
  const guestId = guest.data.guestId
  switch (target.data.type) {
    case 'seat':
      return { kind: 'to-seat', guestId, tableId: target.data.tableId, seat: target.data.seat }
    case 'table':
      return { kind: 'to-table', guestId, tableId: target.data.tableId }
    case 'unseated':
      return { kind: 'unseat', guestId }
    default: {
      const _exhaustive: never = target.data
      return _exhaustive
    }
  }
}

/** Short label for a seat circle: a Chinese name's given name (王小明 → 小明), else initials (Mei Lin → ML). */
export function initials(name: string): string {
  const trimmed = name.trim()
  if (/^\p{Script=Han}+$/u.test(trimmed)) return [...trimmed].slice(-2).join('')
  const words = trimmed.split(/\s+/).filter(Boolean)
  return words
    .slice(0, 2)
    .map((w) => [...w][0] ?? '')
    .join('')
    .toUpperCase()
}

/** Loose, case- and accent-blind match for the planner's search box. */
export function nameMatches(name: string, query: string): boolean {
  const fold = (s: string) =>
    s
      .normalize('NFKD')
      .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim()
  const q = fold(query)
  return q !== '' && fold(name).includes(q)
}
