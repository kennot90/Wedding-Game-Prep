import { useEffect, useState } from 'react'
import { NAME_MAX, NOTE_MAX, type Guest, type SeatingPlan } from '../../../../../shared/seating'
import { findTable, tableCount } from '../../../../../shared/seatingMoves'
import { fmt, sp } from './strings'

export interface GuestEditorProps {
  plan: SeatingPlan
  guest: Guest
  onSave: (edit: { name: string; note: string }) => void
  onMoveToTable: (tableId: string) => void
  onUnseat: () => void
  onRemove: () => void
  onClose: () => void
}

/** The selected guest: rename, note, and moving them without dragging (keyboard, or a fiddly screen). */
export function GuestEditor({ plan, guest, onSave, onMoveToTable, onUnseat, onRemove, onClose }: GuestEditorProps) {
  const [name, setName] = useState(guest.name)
  const [note, setNote] = useState(guest.note ?? '')
  useEffect(() => {
    setName(guest.name)
    setNote(guest.note ?? '')
  }, [guest.id, guest.name, guest.note])
  const commit = () => {
    if (name.trim() !== guest.name || note.trim() !== (guest.note ?? '')) onSave({ name, note })
  }
  const table = guest.seat ? findTable(plan, guest.seat.tableId) : undefined

  return (
    <section className="sp-editor" aria-labelledby="sp-editor-title">
      <div className="sp-editor__head">
        <h3 id="sp-editor-title" className="admin-label">
          {sp.editGuest}
        </h3>
        <button type="button" className="admin-btn admin-btn--small admin-btn--quiet" onClick={onClose}>
          {sp.done}
        </button>
      </div>
      <p className="admin-small admin-muted">
        {table && guest.seat ? fmt(sp.seatOf, { table: table.name, seat: guest.seat.number }) : sp.notSeated}
      </p>
      <label className="sp-field">
        <span className="admin-small">{sp.guestName}</span>
        <input
          className="admin-input"
          value={name}
          maxLength={NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
        />
      </label>
      <label className="sp-field">
        <span className="admin-small">{sp.note}</span>
        <input
          className="admin-input"
          value={note}
          maxLength={NOTE_MAX}
          onChange={(e) => setNote(e.target.value)}
          onBlur={commit}
        />
      </label>
      <label className="sp-field">
        <span className="admin-small">{sp.moveTo}</span>
        <select
          className="admin-input sp-select"
          value=""
          onChange={(e) => e.target.value && onMoveToTable(e.target.value)}
        >
          <option value="">{sp.moveToPick}</option>
          {plan.tables.map((t) => {
            const { seated, seats } = tableCount(plan, t.id)
            const here = guest.seat?.tableId === t.id
            return (
              <option key={t.id} value={t.id} disabled={here || seated >= seats}>
                {t.name} ({seated}/{seats}
                {seated >= seats ? `, ${sp.full}` : ''})
              </option>
            )
          })}
        </select>
      </label>
      <div className="sp-row">
        <button type="button" className="admin-btn admin-btn--outline" disabled={!guest.seat} onClick={onUnseat}>
          {sp.unseat}
        </button>
        <button type="button" className="admin-btn admin-btn--danger-outline" onClick={onRemove}>
          {sp.removeGuest}
        </button>
      </div>
    </section>
  )
}
