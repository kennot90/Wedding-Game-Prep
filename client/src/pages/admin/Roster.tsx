import { languageNames } from '../../../../shared/quiz'
import { useMemo, useState } from 'react'
import type { AdminPlayerRow } from '../../../../shared/protocol'
import { filterRoster, SEARCH_THRESHOLD, sortRoster, type Stage } from './actions'
import { fmt, s } from './strings'
import './roster.css'

/** Every guest in the room, highest score first, with a Remove button for misbehaving nicknames. */
export function Roster({
  roster,
  stage,
  onKick,
  disabled,
}: {
  roster: AdminPlayerRow[]
  stage: Stage
  onKick: (row: AdminPlayerRow) => void
  disabled: boolean
}) {
  const [query, setQuery] = useState('')
  const sorted = useMemo(() => sortRoster(roster), [roster])
  const shown = filterRoster(sorted, query)
  const roundOpen = stage.name === 'question' || stage.name === 'reveal'

  return (
    <section className="admin-card admin-roster" aria-labelledby="admin-roster">
      <div className="admin-roster__head">
        <h2 id="admin-roster" className="admin-card__title">
          {s.rosterTitle}
        </h2>
        <span className="admin-muted admin-small">
          {fmt(s.rosterCount, { shown: shown.length, total: roster.length })}
        </span>
      </div>
      {roster.length > SEARCH_THRESHOLD && (
        <input
          type="search"
          className="admin-input admin-roster__search"
          placeholder={s.searchPlaceholder}
          aria-label={s.searchLabel}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {roster.length === 0 ? (
        <p className="admin-muted admin-roster__empty">{s.noPlayers}</p>
      ) : shown.length === 0 ? (
        <p className="admin-muted admin-roster__empty">{fmt(s.noMatches, { q: query.trim() })}</p>
      ) : (
        <div className="admin-roster__scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col" className="admin-table__rank">
                  {s.colRank}
                </th>
                <th scope="col">{s.colName}</th>
                <th scope="col" className="admin-table__num">
                  {s.colScore}
                </th>
                <th scope="col" className="admin-table__tick">
                  <span className="admin-wide">{s.colAnswered}</span>
                  <span className="admin-narrow" aria-hidden="true">
                    ✓
                  </span>
                </th>
                <th scope="col">
                  <span className="admin-sr">{s.kick}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id} className={row.connected ? undefined : 'is-offline'}>
                  <td className="admin-table__rank">{row.rank}</td>
                  <td>
                    <span className="admin-guest">
                      <span
                        className={`admin-dot${row.connected ? ' is-on' : ''}`}
                        role="img"
                        aria-label={row.connected ? s.isOnline : s.isOffline}
                      />
                      <span className="admin-guest__name">{row.name}</span>
                      <span className="admin-lang">{languageNames[row.lang]}</span>
                    </span>
                  </td>
                  <td className="admin-table__num">{row.score.toLocaleString('en')}</td>
                  <td className="admin-table__tick">
                    {roundOpen && (
                      <span
                        className={`admin-tick${row.answeredCurrent ? ' is-yes' : ''}`}
                        role="img"
                        aria-label={row.answeredCurrent ? s.hasAnswered : s.notAnswered}
                      >
                        {row.answeredCurrent ? '✓' : ''}
                      </span>
                    )}
                  </td>
                  <td className="admin-table__action">
                    <button
                      type="button"
                      className="admin-btn admin-btn--small admin-btn--danger-outline"
                      disabled={disabled}
                      onClick={() => onKick(row)}
                    >
                      {s.kick}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
