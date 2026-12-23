import { AUTO_LIMITS, podiumDone, type AdminSnapshot, type AutoSettings, type Timer } from '../../../../shared/protocol'
import { fmt, s } from './strings'

// The host's auto-run card: what happens next, and the settings typed into it. Pure, so it is tested here.

export type SecondsKey = keyof typeof AUTO_LIMITS

/** In the order a round plays out. */
export const SECONDS_FIELDS: readonly { key: SecondsKey; label: string }[] = [
  { key: 'practiceSec', label: s.autoPractice },
  { key: 'revealSec', label: s.autoReveal },
  { key: 'mapRevealSec', label: s.autoMapReveal },
  { key: 'leaderboardSec', label: s.autoLeaderboard },
  { key: 'breakSec', label: s.autoBreak },
  { key: 'podiumStepSec', label: s.autoPodium },
]

/** One line under the switch: a live countdown when the game will move on by itself, else what to expect. */
export function autoStatus(
  stage: AdminSnapshot['stage'],
  auto: AutoSettings,
  autoStep: Timer | null,
  remainingMs: number,
): string {
  if (stage.name === 'lobby') return auto.on ? s.autoLobby : s.autoLobbyOff
  if (stage.name === 'question') return s.autoQuestion
  if (stage.name === 'podium' && podiumDone(stage.revealed)) return s.autoDone
  if (autoStep === null) return s.autoManual
  switch (autoStep.kind) {
    case 'running':
      return fmt(s.autoNextIn, { n: Math.max(0, Math.ceil(remainingMs / 1000)) })
    case 'paused':
      return s.autoPaused
    default: {
      const _exhaustive: never = autoStep
      return _exhaustive
    }
  }
}

export function secondsChange(key: SecondsKey, value: number): Partial<AutoSettings> {
  switch (key) {
    case 'revealSec':
      return { revealSec: value }
    case 'mapRevealSec':
      return { mapRevealSec: value }
    case 'practiceSec':
      return { practiceSec: value }
    case 'leaderboardSec':
      return { leaderboardSec: value }
    case 'breakSec':
      return { breakSec: value }
    case 'podiumStepSec':
      return { podiumStepSec: value }
    default: {
      const _exhaustive: never = key
      return _exhaustive
    }
  }
}

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string }

export function parseSeconds(text: string, key: SecondsKey): Parsed<number> {
  const { min, max } = AUTO_LIMITS[key]
  const n = Number(text.trim())
  return /^\d+$/.test(text.trim()) && n >= min && n <= max
    ? { ok: true, value: n }
    : { ok: false, error: fmt(s.autoBadSeconds, { min, max }) }
}

/** "3, 7" or "3 7" → [3, 7], sorted without repeats. Empty means no breaks. */
export function parseRounds(text: string): Parsed<number[]> {
  const parts = text.split(/[\s,，、]+/).filter((p) => p !== '')
  const numbers = parts.map(Number)
  if (parts.some((p) => !/^\d+$/.test(p)) || numbers.some((n) => n < 1 || n > 100) || numbers.length > 20)
    return { ok: false, error: s.autoBadRounds }
  return { ok: true, value: [...new Set(numbers)].sort((a, b) => a - b) }
}

export function formatRounds(rounds: readonly number[]): string {
  return rounds.join(', ')
}
