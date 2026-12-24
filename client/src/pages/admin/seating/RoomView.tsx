import { FloorTable } from '../../../FloorTable'
import { ShapeSelect } from './TableCard'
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
  arrangeTable,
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
  selectedId,
  onSelect,
}: {
  plan: SeatingPlan
  selectedId: string | null
  onSelect: (id: string) => void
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
  const selected = plan.tables.find((t) => t.id === selectedId) ?? plan.tables[0]
  const angle = selected?.rotation ?? 0
  function turn(rotation: number) {
    if (selected) onChange(arrangeTable(plan, selected.id, { rotation }))
  }
  function move(id: string, dx: number, dy: number) {
    const from = points.get(id)
    if (from) onChange(placeTable(plan, id, { x: from.x + dx, y: from.y + dy }))
  }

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
      <div className="sp-floor">
        <DndContext
          sensors={sensors}
          onDragEnd={end}
          onDragStart={({ active }) => {
            const pin = PinSchema.safeParse(active.data.current)
            if (pin.success && pin.data.type === 'table-pin') onSelect(pin.data.tableId)
          }}
        >
          <div ref={room} className="sp-room" style={{ aspectRatio: `${ROOM.width} / ${ROOM.height}` }}>
            {plan.fixtures.map((f) => (
              <RoomPin key={f.id} pin={{ type: 'fixture-pin', fixtureId: f.id }} at={f.at} className="sp-room__fixture">
                {f.label}
              </RoomPin>
            ))}
            {plan.tables.map((t) => {
              const active = t.id === selected?.id
              const at = points.get(t.id)
              return (
                at && (
                  <RoomPin
                    key={t.id}
                    pin={{ type: 'table-pin', tableId: t.id }}
                    at={at}
                    className="sp-room__table"
                    name={t.name}
                    active={active}
                    onSelect={() => onSelect(t.id)}
                    onMove={(dx, dy) => move(t.id, dx, dy)}
                  >
                    <svg viewBox="-12 -12 24 24" aria-hidden="true">
                      <FloorTable table={t} selected={active} />
                    </svg>
                  </RoomPin>
                )
              )
            })}
          </div>
        </DndContext>
        {selected && (
          <aside className="sp-adjust" aria-label="Table position">
            <label className="sp-adjust__title">
              {sp.selectedTable}
              <select className="sp-select" value={selected.id} onChange={(e) => onSelect(e.currentTarget.value)}>
                {plan.tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <span className="admin-small admin-muted">{fmt(sp.count, tableCount(plan, selected.id))} seated</span>
            <ShapeSelect
              value={selected.shape ?? 'round'}
              label={`Shape of ${selected.name}`}
              onChange={(shape) => onChange(arrangeTable(plan, selected.id, { shape }))}
            />
            <div className="sp-adjust__group">
              <label htmlFor="sp-angle">
                {sp.rotate}
                <output>{angle}°</output>
              </label>
              <input
                id="sp-angle"
                type="range"
                min="0"
                max="359"
                step="1"
                value={angle}
                aria-label="Rotation in degrees"
                onChange={(e) => turn(e.currentTarget.valueAsNumber)}
              />
              <div className="sp-adjust__buttons">
                <button type="button" aria-label="Rotate 15 degrees left" onClick={() => turn(angle - 15)}>
                  ↶ 15°
                </button>
                <button type="button" aria-label="Rotate 15 degrees right" onClick={() => turn(angle + 15)}>
                  ↷ 15°
                </button>
                <button type="button" aria-label="Rotate 90 degrees clockwise" onClick={() => turn(angle + 90)}>
                  ↻ 90°
                </button>
              </div>
            </div>
            <div className="sp-adjust__group">
              <b>{sp.move}</b>
              <div className="sp-adjust__buttons">
                {directions.map(([name, icon, x, y]) => (
                  <button
                    type="button"
                    key={name}
                    aria-label={`Move table ${name}`}
                    onClick={() => move(selected.id, x, y)}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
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

const directions = [
  ['left', '←', -1, 0],
  ['up', '↑', 0, -1],
  ['down', '↓', 0, 1],
  ['right', '→', 1, 0],
] as const
function RoomPin({
  pin,
  at,
  className,
  children,
  name,
  active,
  onSelect,
  onMove,
}: {
  pin: Pin
  at: Point
  className: string
  children: ReactNode
  name?: string
  active?: boolean
  onSelect?: () => void
  onMove?: (x: number, y: number) => void
}) {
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
      aria-label={name}
      aria-pressed={active}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (!onSelect || !onMove) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
          return
        }
        const direction = directions.find(([name]) => e.key.toLowerCase() === 'arrow' + name)
        if (direction) {
          e.preventDefault()
          onSelect()
          onMove(direction[2], direction[3])
        }
      }}
    >
      {children}
    </div>
  )
}
