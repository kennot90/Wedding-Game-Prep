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
  return new Map(tables.map((t, i) => [t.id, clampTable(t, t.at ?? gridPoint(i, tables.length))]))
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
    tables: plan.tables.map((t) => ({
      id: t.id,
      name: t.name,
      seats: t.seats,
      shape: t.shape,
      rotation: t.rotation,
      at: points.get(t.id) ?? gridPoint(0, 1),
    })),
    fixtures: plan.fixtures.map((f) => ({ label: f.label, at: f.at })),
  }
}

type Layout = Pick<Table, 'shape' | 'seats' | 'rotation'>
export const tableSize = (table: Layout) =>
  table.shape === 'rectangle' ? { width: 16, height: 7 } : { width: 10, height: 10 }

function rotate({ x, y }: Point, angle: number): Point {
  const radians = (angle * Math.PI) / 180
  return { x: x * Math.cos(radians) - y * Math.sin(radians), y: x * Math.sin(radians) + y * Math.cos(radians) }
}

/** Clockwise from the top. Long tables with at least five chairs have a place at each end. */
export function chairPositions(table: Layout): Point[] {
  const { seats, rotation = 0 } = table
  if (table.shape !== 'rectangle')
    return Array.from({ length: seats }, (_, i) => rotate({ x: 0, y: -6.8 }, rotation + (360 * i) / seats))
  const ends = seats >= 5
  const sideSeats = seats - (ends ? 2 : 0)
  const side = (n: number, sign: number) =>
    Array.from({ length: n }, (_, i) => ({
      x: n === 1 ? 0 : sign * (i / (n - 1) - 0.5) * 14.4,
      y: -sign * 5.8,
    }))
  const chairs = side(Math.ceil(sideSeats / 2), 1)
  if (ends) chairs.push({ x: 10.4, y: 0 })
  chairs.push(...side(Math.floor(sideSeats / 2), -1))
  if (ends) chairs.push({ x: -10.4, y: 0 })
  return chairs.map((p) => rotate(p, rotation))
}

/** Keep both the tabletop and the outermost chairs inside the floor, also on a diagonal. */
export function clampTable(table: Layout, point: Point): Point {
  const { width, height } = tableSize(table)
  const corner = rotate({ x: width / 2, y: height / 2 }, table.rotation ?? 0)
  const other = rotate({ x: width / 2, y: -height / 2 }, table.rotation ?? 0)
  const chairs = chairPositions(table)
  function fit(axis: 'x' | 'y', extent: number) {
    const edge = Math.max(Math.abs(corner[axis]), Math.abs(other[axis]), ...chairs.map((p) => Math.abs(p[axis]) + 1.6))
    const margin = Math.ceil(edge * 10) / 10
    return round(Math.max(margin, Math.min(extent - margin, point[axis])))
  }
  return { x: fit('x', ROOM.width), y: fit('y', ROOM.height) }
}
