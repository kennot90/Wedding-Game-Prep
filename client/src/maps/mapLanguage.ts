import type { PlayerStage } from '../../../shared/protocol'
import type { Lang } from '../../../shared/quiz'

/**
 * Google fixes its label language when its script loads, so a guest who switches language needs a page
 * reload to see the map in the new one. That reload waits for a stage with nothing to tap, so it never
 * costs answering time. `labels` is the language the map loaded in, null if no Google map loaded yet.
 */
export function reloadForMapLanguage(labels: Lang | null, lang: Lang, stage: PlayerStage['name']): boolean {
  return labels !== null && labels !== lang && quietStage(stage)
}

/** A stage with nothing for the guest to tap, when a page reload costs them nothing. */
export function quietStage(stage: PlayerStage['name']): boolean {
  switch (stage) {
    case 'lobby':
    case 'leaderboard':
    case 'break':
    case 'podium':
    case 'kicked':
      return true
    case 'question':
    case 'reveal':
      return false
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}
