import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useState, type FormEvent } from 'react'
import { NAME_MAX, type Guest } from '../../../../../shared/seating'
import { splitNames } from '../../../../../shared/seatingMoves'
import type { Drop, GuestDrag } from './dnd'
import { fmt, sp } from './strings'

export interface GuestPanelProps {
  unseated: Guest[]
  total: number
  query: string
  matchCount: number
  selectedId: string | null
  onQuery: (query: string) => void
  onSelect: (guestId: string) => void
  onAdd: (names: string[]) => void
}

/** Adding guests, the search box, and the unseated list (which is also where a guest is dropped to unseat). */
export function GuestPanel(props: GuestPanelProps) {
  const { unseated, total, query, matchCount, selectedId, onQuery, onSelect, onAdd } = props
  const [name, setName] = useState('')
  const [pasted, setPasted] = useState('')
  const pastedNames = splitNames(pasted)
  const drop = useDroppable({ id: 'unseated', data: { type: 'unseated' } satisfies Drop })

  const addOne = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onAdd([name])
    setName('')
  }
  const addPasted = () => {
    onAdd(pastedNames)
    setPasted('')
  }

  return (
    <section className="sp-guests" aria-labelledby="sp-guests-title">
      <h3 id="sp-guests-title" className="admin-label">
        {sp.guests} · {fmt(sp.seatedCount, { seated: total - unseated.length, total })}
      </h3>
      <form className="sp-row" onSubmit={addOne}>
        <input
          className="admin-input"
          value={name}
          maxLength={NAME_MAX}
          placeholder={sp.guestName}
          aria-label={sp.guestName}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="admin-btn admin-btn--primary" disabled={!name.trim()}>
          {sp.addGuest}
        </button>
      </form>
      <details className="sp-paste">
        <summary>{sp.pasteList}</summary>
        <textarea
          className="admin-input sp-paste__box"
          rows={5}
          value={pasted}
          placeholder={sp.pasteHint}
          aria-label={sp.pasteList}
          onChange={(e) => setPasted(e.target.value)}
        />
        <button
          type="button"
          className="admin-btn admin-btn--outline"
          disabled={pastedNames.length === 0}
          onClick={addPasted}
        >
          {fmt(sp.addPasted, { n: pastedNames.length })}
        </button>
      </details>
      <input
        className="admin-input sp-search"
        type="search"
        value={query}
        placeholder={sp.search}
        aria-label={sp.search}
        onChange={(e) => onQuery(e.target.value)}
      />
      {query.trim() && (
        <p className="admin-small admin-muted" role="status">
          {fmt(sp.matches, { n: matchCount })}
        </p>
      )}
      <div ref={drop.setNodeRef} className={`sp-unseated ${drop.isOver ? 'is-over' : ''}`} data-testid="unseated">
        <h4 className="admin-label">
          {sp.unseated} ({unseated.length})
        </h4>
        {unseated.length === 0 ? (
          <p className="admin-small admin-muted">{query.trim() ? sp.unseatedNoMatch : sp.unseatedEmpty}</p>
        ) : (
          <ul className="sp-chips">
            {unseated.map((guest) => (
              <GuestChip key={guest.id} guest={guest} selected={guest.id === selectedId} onSelect={onSelect} />
            ))}
          </ul>
        )}
        <p className="sp-unseated__hint admin-small">{sp.dropHereToUnseat}</p>
      </div>
    </section>
  )
}

function GuestChip({ guest, selected, onSelect }: { guest: Guest; selected: boolean; onSelect: (id: string) => void }) {
  const drag = useDraggable({
    id: `guest:${guest.id}:unseated`,
    data: { type: 'guest', guestId: guest.id } satisfies GuestDrag,
  })
  return (
    <li>
      <button
        type="button"
        ref={drag.setNodeRef}
        className={`sp-chip ${selected ? 'is-selected' : ''} ${drag.isDragging ? 'is-dragging' : ''}`}
        onClick={() => onSelect(guest.id)}
        {...drag.listeners}
      >
        {guest.name}
        {guest.note && (
          <span className="sp-seat__note" aria-hidden="true">
            {' '}
            •
          </span>
        )}
      </button>
    </li>
  )
}
