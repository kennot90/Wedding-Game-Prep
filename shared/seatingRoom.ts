import { ROOM, type Point, type PublicRoom, type SeatingPlan, type Table } from './seating'

// Where things stand on the floor plan, shared by the planner's room view and the guest page.

/** Tables keep the band at the top free for a stage. */
const GRID = { top: 20, bottom: ROOM.height - 6, left: 8, right: ROOM.width - 8 } as const

/** The automatic place for the i-th of n tables: rows across the room, filled left to right. */
export function gridPoint(i: number, n: number): Point {
  const aspect = (GRID.right - GRID.left) / (GRID.bottom - GRID.top)
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * aspect)))
  const rows = Math.max(1, Math.ceil(n / cols))
  const col = i % cols
  const row = Math.floor(i / cols)
  return {
    x: round(GRID.left + ((col + 0.5) * (GRID.right - GRID.left)) / cols),
    y: round(GRID.top + ((row + 0.5) * (GRID.bottom - GRID.top)) / rows),
  }
}

const round = (n: number) => Math.round(n * 10) / 10

/** Every table's centre: where it was placed, or its grid slot. */
export function tablePoints(tables: Table[]): Map<string, Point> {
  return new Map(tables.map((t, i) => [t.id, t.at ?? gridPoint(i, tables.length)]))
}

export function clampPoint(p: Point): Point {
  return {
    x: round(Math.min(ROOM.width, Math.max(0, p.x))),
    y: round(Math.min(ROOM.height, Math.max(0, p.y))),
  }
}

export function publicRoom(plan: SeatingPlan): PublicRoom {
  const points = tablePoints(plan.tables)
  return {
    tables: plan.tables.map((t) => ({ id: t.id, name: t.name, at: points.get(t.id) ?? gridPoint(0, 1) })),
    fixtures: plan.fixtures.map((f) => ({ label: f.label, at: f.at })),
  }
}
