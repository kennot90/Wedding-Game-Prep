import type { Table } from '../../shared/seating'
import { chairPositions, tableSize } from '../../shared/seatingRoom'

/** Draw exactly the same seats on the host's and guest's maps. Never include a guest list. */
export function FloorTable({
  table,
  seat,
  selected = false,
}: {
  table: Table
  seat?: number | null
  selected?: boolean
}) {
  const { width, height } = tableSize(table)
  const label = table.name.replace(/^table\s*(\d+)$/i, '$1')
  const chars = [...label]
  const short = chars.length > 6 ? chars.slice(0, 5).join('') + '…' : label
  return (
    <g
      className={`floor-table ${selected ? 'is-selected' : ''}`}
      data-shape={table.shape ?? 'round'}
      data-rotation={table.rotation ?? 0}
    >
      <title>{table.name}</title>
      <rect
        className="floor-table__top"
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx={table.shape === 'rectangle' ? 1 : 5}
        transform={`rotate(${table.rotation ?? 0})`}
      />
      {chairPositions(table).map(({ x, y }, i) => (
        <circle
          key={i}
          data-seat={i + 1}
          className={seat === i + 1 ? 'floor-table__chair is-mine' : 'floor-table__chair'}
          cx={x}
          cy={y}
          r={seat === i + 1 ? 1.35 : 0.85}
        />
      ))}
      <text
        className="floor-table__name"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={Math.min(3.8, 10 / [...short].length)}
      >
        {short}
      </text>
    </g>
  )
}
