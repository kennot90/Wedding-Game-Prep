import { useEffect, useState } from 'react'
import type { FixtureStage } from './fixtures'

type Fixtures = typeof import('./fixtures')

/**
 * In dev, `?fixture=<stage>` renders a page from sample data instead of the live server.
 * Returns null in production builds and when no fixture is requested.
 */
export function useFixture<T>(pick: (f: Fixtures, stage: FixtureStage) => T): T | null {
  const [value, setValue] = useState<T | null>(null)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const stage = new URLSearchParams(window.location.search).get('fixture')
    if (!stage) return
    import('./fixtures').then((f) => {
      const known = f.FIXTURE_STAGES.find((s) => s === stage)
      if (known) setValue(pick(f, known))
    })
    // `pick` is a stable selector per page; run once on mount.
  }, [])
  return value
}
