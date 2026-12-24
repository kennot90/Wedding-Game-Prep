import { useContext } from 'react'
import { languageTag } from '../../../../../shared/quiz'
import { QuizLanguages } from '../../../lang'
import type { AdminToken } from '../../../../../shared/protocol'
import { useAdminImage } from './api'
import { DOUBLE_POINTS, type RoundDraft } from './draft'
import { fmt, q } from './strings'

interface Props {
  round: RoundDraft
  index: number
  count: number
  token: AdminToken
  hasProblems: boolean
  disabled: boolean
  onEdit: () => void
  onCopy: () => void
  onMove: (by: -1 | 1) => void
  onDelete: () => void
}

export function RoundRow({
  round,
  index,
  count,
  token,
  hasProblems,
  disabled,
  onEdit,
  onCopy,
  onMove,
  onDelete,
}: Props) {
  const languages = useContext(QuizLanguages)
  const n = index + 1
  return (
    // The whole row opens the round; the buttons inside stop the click so they only do their own job.
    <li className={`qe-row${hasProblems ? ' has-problems' : ''}`} onClick={onEdit}>
      <Thumbnail round={round} token={token} />
      <div className="qe-row__text">
        <div className="qe-row__meta">
          <span className="qe-row__number">{n}</span>
          <span className={`admin-badge qe-kind qe-kind--${round.kind}`}>
            {round.kind === 'map' ? q.kindMap : q.kindChoice}
          </span>
          <span>{fmt(q.seconds, { n: Number.isFinite(round.timeLimitSec) ? round.timeLimitSec : '–' })}</span>
          {round.maxPoints === DOUBLE_POINTS && <span className="qe-row__double">{q.doubleShort}</span>}
          {round.practice && <span className="qe-row__practice">{q.practiceShort}</span>}
          {hasProblems && <span className="qe-row__warn">{q.needsWork}</span>}
        </div>
        {languages.map((lang, i) => (
          <p key={lang} lang={languageTag(lang)} className={i === 0 ? 'qe-row__prompt' : 'qe-row__zh'}>
            {round.prompt[lang] || q.noPrompt}
          </p>
        ))}
      </div>
      <div className="qe-row__actions" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="admin-btn admin-btn--outline admin-btn--small" onClick={onEdit}>
          {disabled ? q.view : q.edit}
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--outline admin-btn--small"
          disabled={disabled}
          onClick={onCopy}
        >
          {q.copy}
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--outline admin-btn--small qe-icon"
          aria-label={fmt(q.moveUp, { n })}
          disabled={disabled || index === 0}
          onClick={() => onMove(-1)}
        >
          ↑
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--outline admin-btn--small qe-icon"
          aria-label={fmt(q.moveDown, { n })}
          disabled={disabled || index === count - 1}
          onClick={() => onMove(1)}
        >
          ↓
        </button>
        <button
          type="button"
          className="admin-btn admin-btn--danger-outline admin-btn--small"
          disabled={disabled}
          onClick={onDelete}
        >
          {q.delete}
        </button>
      </div>
    </li>
  )
}

function Thumbnail({ round, token }: { round: RoundDraft; token: AdminToken }) {
  const photo = round.media?.type === 'image' ? round.media.src : null
  const image = useAdminImage(photo, token)
  if (round.media?.type === 'video') return <div className="qe-thumb">{q.videoClue}</div>
  if (!image) return <div className="qe-thumb qe-thumb--empty">{q.noPhoto}</div>
  if (image.status === 'ready') return <img className="qe-thumb" src={image.url} alt="" />
  return <div className="qe-thumb">{image.status === 'loading' ? '…' : q.photoMissing}</div>
}
