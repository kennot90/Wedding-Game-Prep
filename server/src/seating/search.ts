import { publicRoom } from '../../../shared/seatingRoom'
import { pinyin } from 'pinyin-pro'
import { SEAT_MATCHES_MAX, type Guest, type SeatingPlan, type SeatLookup } from '../../../shared/seating'

// Finding a guest by a typed name: any word order, partial words, pinyin for Chinese names, one typo.

/** Lowercase, accents and full-width forms folded, apostrophes dropped, other punctuation turned into spaces. */
export function normalizeName(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .toLowerCase()
    .replace(/['’‘`]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim()
}

const words = (normalized: string) => (normalized === '' ? [] : normalized.split(' '))
const compact = (normalized: string) => normalized.replace(/ /g, '')
const CJK = /\p{Script=Han}/u

/** How well a name fits the query, best first. */
const FITS = ['exact', 'prefix', 'inside', 'typo'] as const
type Fit = (typeof FITS)[number]

/** Chinese characters in toneless pinyin, one word each ("王小明" → "wang xiao ming"). ü is typed as v or u. */
function pinyinForms(normalized: string): string[] {
  if (!CJK.test(normalized)) return []
  const spelt = (v: boolean) =>
    normalizeName(
      pinyin(normalized, { toneType: 'none', type: 'array', nonZh: 'consecutive', v, surname: 'head' }).join(' '),
    )
  return [...new Set([spelt(true), spelt(false).replace(/ü/g, 'u')])]
}

function fit(query: string, name: string): Fit | null {
  const qWords = words(query)
  const nWords = words(name)
  const nCompact = compact(name)
  if (compact(query) === nCompact || [...qWords].sort().join(' ') === [...nWords].sort().join(' ')) return 'exact'
  if (qWords.every((q) => nWords.some((n) => n.startsWith(q)))) return 'prefix'
  // "meilin" for "Mei Lin", or the middle of a Chinese name.
  if (qWords.every((q) => nCompact.includes(q))) return 'inside'
  if (qWords.every((q) => nCompact.includes(q) || nWords.some((n) => isTypo(q, n)))) return 'typo'
  return null
}

function bestFit(queries: string[], forms: string[]): Fit | null {
  const found = queries.flatMap((q) => forms.map((form) => fit(q, form)))
  return FITS.find((f) => found.includes(f)) ?? null
}

/** One slip: a wrong, missing, extra or swapped letter in a 3+ letter word, or one wrong character in 3+ hanzi. */
function isTypo(q: string, n: string): boolean {
  if (CJK.test(q)) {
    if (q.length < 3 || n.length < q.length) return false
    for (let start = 0; start + q.length <= n.length; start++) {
      let differences = 0
      for (let i = 0; i < q.length && differences < 2; i++) if (q[i] !== n[start + i]) differences++
      if (differences <= 1) return true
    }
    return false
  }
  return q.length >= 3 && withinOneEdit(q, n)
}

function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (i === a.length && i === b.length) return true
  const rest = (x: number, y: number) => a.slice(x) === b.slice(y)
  if (a.length === b.length) return rest(i + 1, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(i + 2, i + 2))
  return a.length > b.length ? rest(i + 1, i) : rest(i, i + 1)
}

export type Search = { kind: 'found'; guests: Guest[] } | { kind: 'none' } | { kind: 'too-many' }

/**
 * The guests a typed name could mean. Privacy: never more than SEAT_MATCHES_MAX, and a query that fits more
 * people than that returns no names at all, so short queries cannot walk the guest list.
 */
export function findGuests(guests: Guest[], rawQuery: string): Search {
  const query = normalizeName(rawQuery)
  if (query === '') return { kind: 'none' }

  const forms = guests.map((guest) => {
    const name = normalizeName(guest.name)
    return [name, ...pinyinForms(name)]
  })
  const rank = (queries: string[]) => {
    const byFit = new Map<Fit, Guest[]>(FITS.map((f) => [f, []]))
    guests.forEach((guest, i) => {
      const f = bestFit(queries, forms[i] ?? [])
      if (f) byFit.get(f)?.push(guest)
    })
    return byFit
  }
  // The characters as typed first; only if nobody fits, how they sound (a homophone picked from the keyboard).
  let byFit = rank([query])
  if (CJK.test(query) && [...byFit.values()].every((list) => list.length === 0)) byFit = rank(pinyinForms(query))
  const tier = (f: Fit) => byFit.get(f) ?? []
  // Typos only count when nothing fits directly, so "Wong" never also offers "Wang".
  const direct = [...tier('exact'), ...tier('prefix'), ...tier('inside')]
  const candidates = direct.length > 0 ? direct : tier('typo')

  const reply = (list: Guest[]): Search => {
    if (list.length === 0) return { kind: 'none' }
    if (list.length > SEAT_MATCHES_MAX) return { kind: 'too-many' }
    return { kind: 'found', guests: list }
  }
  if (candidates.length <= SEAT_MATCHES_MAX) return reply(candidates)
  // Too many loose fits: the best tier alone may still be few enough (an exact full name among many Tans).
  return reply(FITS.map(tier).find((list) => list.length > 0) ?? [])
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
