import {
  DndContext,
  DragOverlay,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { useState, type ReactNode } from 'react'
import type { Guest, SeatingPlan } from '../../../../../shared/seating'
import type { Move, TableChange } from '../../../../../shared/seatingMoves'
import { dropMove, GuestDragSchema, nameMatches } from './dnd'
import { GuestPanel } from './GuestPanel'
import { sp } from './strings'
import { TableCard } from './TableCard'

export interface TablesViewProps {
  plan: SeatingPlan
  query: string
  selectedId: string | null
  editor: ReactNode
  onQuery: (query: string) => void
  onSelect: (guestId: string) => void
  onAdd: (names: string[]) => void
  onMove: (move: Move) => void
  onRename: (tableId: string, name: string) => void
  onArrange: (id: string, change: TableChange) => void
  onSeats: (tableId: string, seats: number) => void
  onRemoveTable: (tableId: string) => void
}

/** Under the finger or cursor first; nearest overlap when the pointer is between targets. */
const collision: CollisionDetection = (args) => {
  const under = pointerWithin(args)
  // A chair is inside the table diagram. Always prefer it to a general drop on the table.
  const chair = under.find((hit) => hit.data?.droppableContainer.data.current?.type === 'seat')
  return chair ? [chair] : under.length > 0 ? under : rectIntersection(args)
}

/** Guests on the left, tables on the right; drag a guest between them. */
export function TablesView(props: TablesViewProps) {
  const { plan, query, selectedId, onMove } = props
  const [dragging, setDragging] = useState<Guest | null>(null)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    // A short hold before a drag, so a finger can still scroll the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
  )

  const matches = new Set(query.trim() ? plan.guests.filter((g) => nameMatches(g.name, query)).map((g) => g.id) : [])
  const unseated = plan.guests.filter((g) => g.seat === null && (!query.trim() || matches.has(g.id)))
  const seatsOf = (tableId: string, seats: number) => {
    const row: (Guest | null)[] = Array.from({ length: seats }, () => null)
    for (const g of plan.guests) if (g.seat?.tableId === tableId) row[g.seat.number - 1] = g
    return row
  }

  const start = ({ active }: DragStartEvent) => {
    const drag = GuestDragSchema.safeParse(active.data.current)
    setDragging(drag.success ? (plan.guests.find((g) => g.id === drag.data.guestId) ?? null) : null)
  }
  const end = ({ active, over }: DragEndEvent) => {
    setDragging(null)
    const move = dropMove(active.data.current, over?.data.current)
    if (move) onMove(move)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={start}
      onDragEnd={end}
      onDragCancel={() => setDragging(null)}
    >
      <div className={`sp-layout ${dragging ? 'is-dragging' : ''}`}>
        <aside className="sp-side">
          {props.editor}
          <GuestPanel
            unseated={unseated}
            total={plan.guests.length}
            query={query}
            matchCount={matches.size}
            selectedId={selectedId}
            onQuery={props.onQuery}
            onSelect={props.onSelect}
            onAdd={props.onAdd}
          />
        </aside>
        <div className="sp-tables">
          {plan.tables.length === 0 && <p className="admin-muted sp-empty">{sp.noTables}</p>}
          {plan.tables.map((table) => (
            <TableCard
              key={table.id}
              table={table}
              seats={seatsOf(table.id, table.seats)}
              matches={matches}
              selectedId={selectedId}
              onSelect={props.onSelect}
              onRename={(name) => props.onRename(table.id, name)}
              onArrange={(change) => props.onArrange(table.id, change)}
              onSeats={(seats) => props.onSeats(table.id, seats)}
              onRemove={() => props.onRemoveTable(table.id)}
            />
          ))}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && <div className="sp-chip sp-chip--overlay">{dragging.name}</div>}
      </DragOverlay>
    </DndContext>
  )
}
