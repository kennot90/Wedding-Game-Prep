import type { AdminToken } from '../../../../../shared/protocol'
import {
  SavedPlanSchema,
  SeatingRefusalSchema,
  type SavedPlan,
  type SeatingPlan,
  type SeatingRefusal,
} from '../../../../../shared/seating'
import { fmt, sp } from './strings'

// The planner's calls to /api/admin/seating. Responses are parsed here, at the boundary.

export type Saved = SavedPlan | { ok: false; changedElsewhere: boolean; text: string }

function reasonText(error: SeatingRefusal['error']): string {
  switch (error) {
    case 'unauthorized':
      return sp.errUnauthorized
    case 'changed-elsewhere':
      return sp.conflictTitle
    case 'invalid-plan':
    case 'invalid':
      return sp.errInvalid
    case 'too-large':
      return sp.errTooLarge
    case 'bad-query':
    case 'rate-limited':
    case 'server':
      return sp.errServer
    default: {
      const _exhaustive: never = error
      return _exhaustive
    }
  }
}

async function refusal(res: Response): Promise<{ error: SeatingRefusal['error'] | null; text: string }> {
  const body = SeatingRefusalSchema.safeParse(await res.json().catch(() => null))
  if (!body.success) return { error: null, text: `${sp.errServer} (${res.status})` }
  return { error: body.data.error, text: reasonText(body.data.error) }
}

export async function loadSeating(token: AdminToken): Promise<SavedPlan | { ok: false; text: string }> {
  try {
    if (import.meta.env.MODE === 'pages') return (await import('../../../demo/room')).readPlan()
    const res = await fetch('/api/admin/seating', { headers: { 'x-admin-token': token } })
    if (!res.ok) return { ok: false, text: (await refusal(res)).text }
    return SavedPlanSchema.parse(await res.json())
  } catch {
    return { ok: false, text: sp.errOffline }
  }
}

/** `basedOn` is the version this copy started from; null overwrites whatever is saved. */
export async function saveSeating(token: AdminToken, plan: SeatingPlan, basedOn: string | null): Promise<Saved> {
  try {
    if (import.meta.env.MODE === 'pages') return (await import('../../../demo/room')).writePlan(plan)
    const res = await fetch('/api/admin/seating', {
      method: 'PUT',
      headers: {
        'x-admin-token': token,
        'content-type': 'application/json',
        ...(basedOn === null ? {} : { 'if-match': basedOn }),
      },
      body: JSON.stringify(plan),
    })
    if (!res.ok) {
      const { error, text } = await refusal(res)
      return { ok: false, changedElsewhere: error === 'changed-elsewhere', text: fmt(sp.saveFailed, { reason: text }) }
    }
    return SavedPlanSchema.parse(await res.json())
  } catch {
    return { ok: false, changedElsewhere: false, text: fmt(sp.saveFailed, { reason: sp.errOffline }) }
  }
}
