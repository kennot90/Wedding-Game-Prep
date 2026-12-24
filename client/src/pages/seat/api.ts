import {
  seatQueryLongEnough,
  SeatLookupSchema,
  SeatingRefusalSchema,
  type SeatLookup,
} from '../../../../shared/seating'

/** A lookup, or why there is none: the server refused the query, or the phone could not reach it. */
export type SeatSearch = SeatLookup | { kind: 'too-short' } | { kind: 'rate-limited' } | { kind: 'offline' }

export async function searchSeat(query: string, signal?: AbortSignal): Promise<SeatSearch> {
  if (import.meta.env.MODE === 'pages') {
    const { readPlan } = await import('../../demo/room')
    const { lookup, normalizeName } = await import('../../../../server/src/seating/search')
    return seatQueryLongEnough(normalizeName(query)) ? lookup(readPlan().plan, query) : { kind: 'too-short' }
  }
  try {
    const res = await fetch(`/api/seat?q=${encodeURIComponent(query)}`, { signal })
    if (res.ok) return SeatLookupSchema.parse(await res.json())
    const refusal = SeatingRefusalSchema.safeParse(await res.json().catch(() => null))
    if (refusal.success && refusal.data.error === 'bad-query') return { kind: 'too-short' }
    if (refusal.success && refusal.data.error === 'rate-limited') return { kind: 'rate-limited' }
    return { kind: 'offline' }
  } catch (error) {
    if (signal?.aborted) throw error
    return { kind: 'offline' }
  }
}
