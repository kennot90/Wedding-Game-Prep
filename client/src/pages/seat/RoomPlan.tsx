import { ROOM, type PublicRoom } from '../../../../shared/seating'
import { useLang } from '../../lang'
import { st } from './strings'

const TABLE_R = 5.5

/** The room from above: every table and landmark, with the guest's own table filled in. */
export function RoomPlan({ room, highlight }: { room: PublicRoom; highlight: string }) {
  const { lang } = useLang()
  const mine = room.tables.find((t) => t.id === highlight)
  return (
    <svg
      className="seat-room"
      viewBox={`-2 -2 ${ROOM.width + 4} ${ROOM.height + 4}`}
      role="img"
      aria-label={st(lang, 'roomAlt', { table: mine?.name ?? '' })}
    >
      <rect className="seat-room__floor" x={-1} y={-1} width={ROOM.width + 2} height={ROOM.height + 2} rx={3} />
      {room.fixtures.map((f, i) => {
        const width = Math.max(14, [...f.label].length * 2.6 + 5)
        return (
          <g key={i}>
            <rect
              className="seat-room__fixture"
              x={f.at.x - width / 2}
              y={f.at.y - 3.5}
              width={width}
              height={7}
              rx={1.8}
            />
            <text className="seat-room__label" x={f.at.x} y={f.at.y + 1.2} textAnchor="middle">
              {f.label}
            </text>
          </g>
        )
      })}
      {room.tables.map((t) => {
        const isMine = t.id === highlight
        return (
          <g key={t.id} className={isMine ? 'seat-room__mine' : undefined}>
            {isMine && <circle className="seat-room__pulse" cx={t.at.x} cy={t.at.y} r={TABLE_R + 2.2} />}
            <circle className="seat-room__table" cx={t.at.x} cy={t.at.y} r={TABLE_R} />
            <text className="seat-room__name" x={t.at.x} y={t.at.y + 1.2} textAnchor="middle">
              {shortName(t.name)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** "Table 7" fits in a circle as "7"; other names are cut to a few characters. */
function shortName(name: string): string {
  const numbered = /^table\s*(\d+)$/i.exec(name.trim())
  if (numbered?.[1]) return numbered[1]
  const chars = [...name.trim()]
  return chars.length > 6 ? `${chars.slice(0, 5).join('')}…` : name.trim()
}
