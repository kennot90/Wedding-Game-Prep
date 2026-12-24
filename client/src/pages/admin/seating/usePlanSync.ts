import { useCallback, useEffect, useRef, useState } from 'react'
import type { AdminToken } from '../../../../../shared/protocol'
import type { SeatingPlan } from '../../../../../shared/seating'
import { loadSeating, saveSeating } from './api'

const AUTOSAVE_MS = import.meta.env.MODE === 'pages' ? 0 : 700

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'failed'; text: string }
  /** Another device saved since this page loaded. Autosave stops until the host picks a side. */
  | { kind: 'conflict' }

export type PlanSync =
  | { kind: 'loading' }
  | { kind: 'load-failed'; text: string; retry: () => void }
  | {
      kind: 'ready'
      plan: SeatingPlan
      dirty: boolean
      save: SaveState
      change: (next: SeatingPlan) => void
      retry: () => void
      loadTheirs: () => void
      keepMine: () => void
    }

/**
 * Holds the planner's copy of the plan and autosaves it shortly after each change, one save at a time, each based
 * on the version the last save returned. A change made during a save is saved right after it.
 */
export function usePlanSync(token: AdminToken): PlanSync {
  const [plan, setPlan] = useState<SeatingPlan | null>(null)
  // The plan object the server last confirmed; `plan !== saved` means unsaved changes.
  const [saved, setSaved] = useState<SeatingPlan | null>(null)
  const [save, setSave] = useState<SaveState>({ kind: 'idle' })
  const [loadError, setLoadError] = useState<string | null>(null)
  const version = useRef<string | null>(null)
  const [loads, setLoads] = useState(0)

  useEffect(() => {
    let live = true
    setLoadError(null)
    void loadSeating(token).then((loaded) => {
      if (!live) return
      if (!loaded.ok) return setLoadError(loaded.text)
      version.current = loaded.version
      setPlan(loaded.plan)
      setSaved(loaded.plan)
      setSave({ kind: 'idle' })
    })
    return () => {
      live = false
    }
  }, [token, loads])

  const send = useCallback(
    async (sending: SeatingPlan, basedOn: string | null) => {
      setSave({ kind: 'saving' })
      const result = await saveSeating(token, sending, basedOn)
      if (result.ok) {
        version.current = result.version
        setSaved(sending)
        setSave({ kind: 'idle' })
      } else setSave(result.changedElsewhere ? { kind: 'conflict' } : { kind: 'failed', text: result.text })
    },
    [token],
  )

  const dirty = plan !== null && plan !== saved
  useEffect(() => {
    if (!plan || !dirty || save.kind !== 'idle') return
    const timer = window.setTimeout(() => void send(plan, version.current), AUTOSAVE_MS)
    return () => window.clearTimeout(timer)
  }, [plan, dirty, save.kind, send])

  // Closing the tab mid-save or with a pending change would lose the last move.
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (loadError !== null) return { kind: 'load-failed', text: loadError, retry: () => setLoads((n) => n + 1) }
  if (!plan) return { kind: 'loading' }
  return {
    kind: 'ready',
    plan,
    dirty,
    save,
    change: setPlan,
    retry: () => setSave({ kind: 'idle' }),
    loadTheirs: () => setLoads((n) => n + 1),
    keepMine: () => void send(plan, null),
  }
}
