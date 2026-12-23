import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { z } from 'zod'
import { FIXTURE_LABEL_MAX, ROOM, type Point, type SeatingPlan } from '../../../../../shared/seating'
import {
  addFixture,
  clearLayout,
  placeFixture,
  placeTable,
  removeFixture,
  tableCount,
} from '../../../../../shared/seatingMoves'
import { clampPoint, tablePoints } from '../../../../../shared/seatingRoom'
import { fmt, sp } from './strings'

const PinSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('table-pin'), tableId: z.string() }),
  z.object({ type: z.literal('fixture-pin'), fixtureId: z.string() }),
])
type Pin = z.infer<typeof PinSchema>

/** The floor plan: drag tables and landmarks (stage, entrance) to where they really are. */
export function RoomView({
  plan,
  onChange,
  newId,
}: {
  plan: SeatingPlan
  onChange: (plan: SeatingPlan) => void
  newId: () => string
}) {
  const room = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState('')
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 3 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
  )
  const points = tablePoints(plan.tables)

  const end = ({ active, delta }: DragEndEvent) => {
    const pin = PinSchema.safeParse(active.data.current)
    const box = room.current?.getBoundingClientRect()
    if (!pin.success || !box || box.width === 0) return
    const shift = (from: Point) =>
      clampPoint({
        x: from.x + (delta.x / box.width) * ROOM.width,
        y: from.y + (delta.y / box.height) * ROOM.height,
      })
    switch (pin.data.type) {
      case 'table-pin': {
        const from = points.get(pin.data.tableId)
        if (from) onChange(placeTable(plan, pin.data.tableId, shift(from)))
        return
      }
      case 'fixture-pin': {
        const fixtureId = pin.data.fixtureId
        const from = plan.fixtures.find((f) => f.id === fixtureId)?.at
        if (from) onChange(placeFixture(plan, fixtureId, shift(from)))
        return
      }
      default: {
        const _exhaustive: never = pin.data
        return _exhaustive
      }
    }
  }

  const add = (e: FormEvent) => {
    e.preventDefault()
    onChange(addFixture(plan, newId(), label, { x: ROOM.width / 2, y: 6 }))
    setLabel('')
  }

  return (
    <section className="sp-roomview">
      <p className="admin-small admin-muted">{sp.roomLead}</p>
      <DndContext sensors={sensors} onDragEnd={end}>
        <div ref={room} className="sp-room" style={{ aspectRatio: `${ROOM.width} / ${ROOM.height}` }}>
          {plan.fixtures.map((f) => (
            <RoomPin key={f.id} pin={{ type: 'fixture-pin', fixtureId: f.id }} at={f.at} className="sp-room__fixture">
              {f.label}
            </RoomPin>
          ))}
          {plan.tables.map((t) => {
            const { seated, seats } = tableCount(plan, t.id)
            const at = points.get(t.id)
            return (
              at && (
                <RoomPin key={t.id} pin={{ type: 'table-pin', tableId: t.id }} at={at} className="sp-room__table">
                  <b>{t.name}</b>
                  <small>
                    {seated}/{seats}
                  </small>
                </RoomPin>
              )
            )
          })}
        </div>
      </DndContext>
      <form className="sp-row" onSubmit={add}>
        <input
          className="admin-input"
          value={label}
          maxLength={FIXTURE_LABEL_MAX}
          placeholder={sp.landmarkName}
          aria-label={sp.landmarkName}
          onChange={(e) => setLabel(e.target.value)}
        />
        <button type="submit" className="admin-btn admin-btn--outline" disabled={!label.trim()}>
          {sp.addLandmark}
        </button>
      </form>
      <div className="sp-row sp-row--wrap">
        {plan.fixtures.map((f) => (
          <button
            key={f.id}
            type="button"
            className="admin-btn admin-btn--small admin-btn--quiet"
            onClick={() => onChange(removeFixture(plan, f.id))}
          >
            {fmt(sp.removeLandmark, { label: f.label })} ×
          </button>
        ))}
        <button
          type="button"
          className="admin-btn admin-btn--small admin-btn--outline"
          onClick={() => onChange(clearLayout(plan))}
        >
          {sp.resetLayout}
        </button>
      </div>
    </section>
  )
}

function RoomPin({ pin, at, className, children }: { pin: Pin; at: Point; className: string; children: ReactNode }) {
  const id = pin.type === 'table-pin' ? `room-table:${pin.tableId}` : `room-fixture:${pin.fixtureId}`
  const drag = useDraggable({ id, data: pin })
  const t = drag.transform
  return (
    <div
      ref={drag.setNodeRef}
      className={`${className} ${drag.isDragging ? 'is-dragging' : ''}`}
      style={{
        left: `${(at.x / ROOM.width) * 100}%`,
        top: `${(at.y / ROOM.height) * 100}%`,
        transform: `translate(-50%, -50%)${t ? ` translate3d(${t.x}px, ${t.y}px, 0)` : ''}`,
      }}
      {...drag.listeners}
      {...drag.attributes}
    >
      {children}
    </div>
  )
}
