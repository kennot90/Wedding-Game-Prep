import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { EMPTY_PLAN, SeatingPlanSchema, type SeatingPlan } from '../../../shared/seating'

// The plan lives in <data dir>/seating.json (gitignored: it is the couple's guest list).

/** Changes whenever the saved plan does, so a planner can tell its copy is out of date. */
export const planVersion = (plan: SeatingPlan) =>
  createHash('sha256').update(JSON.stringify(plan)).digest('hex').slice(0, 16)

export function seatingFile(dataDir: string): string {
  return path.join(dataDir, 'seating.json')
}

/** No file yet means an empty plan. A file that fails the schema throws: better a 500 than silently wiping it. */
export function loadPlan(file: string): SeatingPlan {
  if (!existsSync(file)) return EMPTY_PLAN
  return SeatingPlanSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
}

/**
 * Synchronous on purpose: the version check and the write happen in one turn of the event loop, so two saves
 * can never both pass the check. Written whole and renamed into place, so a crash never leaves half a file.
 */
export function savePlan(file: string, plan: SeatingPlan): void {
  mkdirSync(path.dirname(file), { recursive: true })
  const temporary = `${file}.tmp`
  writeFileSync(temporary, JSON.stringify(plan, null, 2) + '\n', { mode: 0o600 })
  renameSync(temporary, file)
}
