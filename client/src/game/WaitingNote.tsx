import { t, type StringKey } from '../../../shared/i18n'
import type { Lang } from '../../../shared/quiz'
import type { WaitingReason } from './round'

const TEXT: Record<WaitingReason, StringKey> = {
  sending: 'sending',
  locked: 'lockedIn',
  paused: 'paused',
  'time-up': 'timeUp',
}

/** Takes the Confirm button's place while the phone cannot change its answer. */
export function WaitingNote({ why, lang }: { why: WaitingReason; lang: Lang }) {
  return (
    <p className={`waiting waiting--${why}`} role="status">
      {t(lang, TEXT[why])}
    </p>
  )
}
