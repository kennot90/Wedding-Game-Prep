import { chairPositions, tableSize } from '../../../../../shared/seatingRoom'
import type { TableChange } from '../../../../../shared/seatingMoves'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useEffect, useState } from 'react'
import {
  SEATS_MAX,
  SEATS_MIN,
  TableShapeSchema,
  type Guest,
  type Table,
  type TableShape,
  type Point,
} from '../../../../../shared/seating'
import type { Drop, GuestDrag } from './dnd'
import { initials } from './dnd'
import { fmt, sp } from './strings'

export interface TableCardProps {
  table: Table
  /** Index = seat number - 1. */
  seats: (Guest | null)[]
  matches: Set<string>
  selectedId: string | null
  onSelect: (guestId: string) => void
  onRename: (name: string) => void
  onArrange: (change: TableChange) => void
  onSeats: (seats: number) => void
  onRemove: () => void
}

const SEAT_OPTIONS = Array.from({ length: SEATS_MAX - SEATS_MIN + 1 }, (_, i) => SEATS_MIN + i)

export function ShapeSelect({
  value,
  label,
  onChange,
}: {
  value: TableShape
  label: string
  onChange: (shape: TableShape) => void
}) {
  return (
    <label className="sp-inline">
      {sp.shape}
      <select
        className="sp-select"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(TableShapeSchema.parse(e.currentTarget.value))}
      >
        {TableShapeSchema.options.map((shape) => (
          <option key={shape} value={shape}>
            {sp[shape]}
          </option>
        ))}
      </select>
    </label>
  )
}

/** A drop target for each numbered chair and a matching list with full names. */
export function TableCard({
  table,
  seats,
  matches,
  selectedId,
  onSelect,
  onRename,
  onArrange,
  onSeats,
  onRemove,
}: TableCardProps) {
  const chairs = chairPositions(table)
  const rectangle = table.shape === 'rectangle'
  const { width, height } = tableSize(table)
  const scale = 100 / (rectangle ? 24 : 16.6)
  const angle = table.rotation ?? 0
  const seated = seats.filter((g) => g !== null).length
  const full = seated >= table.seats
  const centre = useDroppable({ id: `table:${table.id}`, data: { type: 'table', tableId: table.id } satisfies Drop })

  return (
    <article className={`sp-table ${full ? 'is-full' : ''}`} aria-label={table.name}>
      <header className="sp-table__head">
        <NameField value={table.name} onCommit={onRename} />
        <span
          className={`sp-count ${full ? 'sp-count--full' : ''}`}
          aria-label={`${seated} of ${table.seats} seats taken`}
        >
          {fmt(sp.count, { seated, seats: table.seats })}
          {full && <b> {sp.fullBadge}</b>}
        </span>
      </header>
      <div className="sp-table__settings">
        <ShapeSelect
          value={table.shape ?? 'round'}
          label={`Shape of ${table.name}`}
          onChange={(shape) => onArrange({ shape })}
        />
        <button
          type="button"
          className="sp-turn"
          aria-label={`Rotate ${table.name} 90 degrees clockwise`}
          onClick={() => onArrange({ rotation: angle + 90 })}
        >
          ↻ 90°
        </button>
      </div>
      <div className="sp-table__body">
        <div
          ref={centre.setNodeRef}
          className={`sp-ring ${rectangle ? 'sp-ring--rectangle' : ''}`}
          data-rotation={angle}
        >
          <div
            style={{ width: `${width * scale}%`, height: `${height * scale}%` }}
            className={`sp-ring__table ${centre.isOver ? (full ? 'is-over-full' : 'is-over') : ''}`}
          >
            <div className="sp-top" style={{ transform: `rotate(${angle}deg)` }} />
            <span>{table.name}</span>
          </div>
          {seats.map((guest, i) => (
            <RingSeat
              key={i}
              tableId={table.id}
              number={i + 1}
              position={chairs[i]}
              scale={scale}
              compact={table.seats > 12 && rectangle}
              guest={guest}
              match={guest !== null && matches.has(guest.id)}
              selected={guest !== null && guest.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </div>
        <ol className="sp-seats">
          {seats.map((guest, i) => (
            <SeatRow
              key={i}
              tableId={table.id}
              number={i + 1}
              guest={guest}
              match={guest !== null && matches.has(guest.id)}
              selected={guest !== null && guest.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </ol>
      </div>
      <footer className="sp-table__foot">
        <label className="sp-inline">
          {sp.seatsPerTable}
          <select
            className="sp-select"
            value={table.seats}
            onChange={(e) => onSeats(Number(e.target.value))}
            aria-label={`${sp.seatsPerTable} at ${table.name}`}
          >
            {SEAT_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="admin-btn admin-btn--small admin-btn--danger-outline" onClick={onRemove}>
          {sp.removeTable}
        </button>
      </footer>
    </article>
  )
}

/** Typing changes only this field; the plan gets the name on Enter or when the field loses focus. */
function NameField({ value, onCommit }: { value: string; onCommit: (name: string) => void }) {
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const commit = () => (text.trim() ? onCommit(text) : setText(value))
  return (
    <input
      className="sp-table__name"
      value={text}
      maxLength={40}
      aria-label={sp.tableName}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setText(value)
      }}
    />
  )
}

interface SeatProps {
  tableId: string
  number: number
  guest: Guest | null
  match: boolean
  selected: boolean
  onSelect: (guestId: string) => void
}

/** A seat is a drop target, and when someone sits there, also something to drag them away by. */
function useSeat({ tableId, number, guest }: Pick<SeatProps, 'tableId' | 'number' | 'guest'>, where: string) {
  const drop = useDroppable({
    id: `seat:${tableId}:${number}:${where}`,
    data: { type: 'seat', tableId, seat: number } satisfies Drop,
  })
  const drag = useDraggable({
    id: `guest:${guest?.id ?? 'none'}:${where}:${tableId}:${number}`,
    data: guest ? ({ type: 'guest', guestId: guest.id } satisfies GuestDrag) : undefined,
    disabled: !guest,
  })
  const ref = (el: HTMLElement | null) => {
    drop.setNodeRef(el)
    drag.setNodeRef(el)
  }
  return { ref, isOver: drop.isOver, isDragging: drag.isDragging, handlers: guest ? drag.listeners : undefined }
}

function seatClass(base: string, p: SeatProps, state: { isOver: boolean; isDragging: boolean }) {
  return [
    base,
    p.guest ? 'is-taken' : 'is-empty',
    p.match && 'is-match',
    p.selected && 'is-selected',
    state.isOver && 'is-over',
    state.isDragging && 'is-dragging',
  ]
    .filter(Boolean)
    .join(' ')
}

function RingSeat(props: SeatProps & { position: Point; scale: number; compact: boolean }) {
  const seat = useSeat(props, 'ring')

  const label = props.guest
    ? `${fmt(sp.seatLabel, { n: props.number })}: ${props.guest.name}`
    : fmt(sp.seatLabel, { n: props.number })
  return (
    <button
      type="button"
      ref={seat.ref}
      className={seatClass('sp-ring__seat', props, seat)}
      style={{
        left: `${50 + props.scale * props.position.x}%`,
        top: `${50 + props.scale * props.position.y}%`,
        ...(props.compact ? { width: '9.6%', height: '9.6%', margin: '-4.8% 0 0 -4.8%' } : {}),
      }}
      title={label}
      aria-label={label}
      onClick={() => props.guest && props.onSelect(props.guest.id)}
      {...seat.handlers}
    >
      {props.guest ? initials(props.guest.name) : props.number}
    </button>
  )
}

function SeatRow(props: SeatProps) {
  const seat = useSeat(props, 'list')
  return (
    <li
      ref={seat.ref}
      className={seatClass('sp-seat', props, seat)}
      data-seat={props.number}
      onClick={() => props.guest && props.onSelect(props.guest.id)}
      {...seat.handlers}
    >
      <span className="sp-seat__n">{props.number}</span>
      <span className="sp-seat__name">{props.guest ? props.guest.name : sp.emptySeat}</span>
      {props.guest?.note && (
        <span className="sp-seat__note" title={props.guest.note} aria-hidden="true">
          •
        </span>
      )}
    </li>
  )
}
