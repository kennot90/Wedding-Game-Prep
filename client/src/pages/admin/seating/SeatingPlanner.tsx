import { useRef, useState, type ChangeEvent } from 'react'
import type { AdminToken } from '../../../../../shared/protocol'
import { SEATS_DEFAULT, SEATS_MAX, SEATS_MIN, type SeatingPlan } from '../../../../../shared/seating'
import {
  addGuests,
  addTable,
  applyMove,
  findTable,
  guestsAt,
  removeGuest,
  removeTable,
  renameTable,
  setTableSeats,
  updateGuest,
  type Move,
  type MoveError,
} from '../../../../../shared/seatingMoves'
import type { Confirm } from '../actions'
import { ConfirmDialog } from '../ConfirmDialog'
import { importCsv, planToCsv } from './csv'
import { GuestEditor } from './GuestEditor'
import { RoomView } from './RoomView'
import { fmt, sp } from './strings'
import { TablesView } from './TablesView'
import { usePlanSync, type PlanSync, type SaveState } from './usePlanSync'
import '../controls.css'
import './seating.css'

type Notice = { tone: 'ok' | 'error' | 'info'; text: string }
type Ready = Extract<PlanSync, { kind: 'ready' }>

/** Random ids that also work on plain-http LAN addresses, where crypto.randomUUID is unavailable. */
function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The "Seating" tab on /admin: guests, round tables and the room, autosaved. */
export function SeatingPlanner({ token }: { token: AdminToken }) {
  const sync = usePlanSync(token)
  switch (sync.kind) {
    case 'loading':
      return <p className="admin-muted">{sp.loading}</p>
    case 'load-failed':
      return (
        <p className="admin-alert admin-alert--error" role="alert">
          <span>{sync.text}</span>
          <button type="button" className="admin-btn admin-btn--small admin-btn--outline" onClick={sync.retry}>
            {sp.retry}
          </button>
        </p>
      )
    case 'ready':
      return <Planner sync={sync} />
    default: {
      const _exhaustive: never = sync
      return _exhaustive
    }
  }
}

function Planner({ sync }: { sync: Ready }) {
  const { plan, change } = sync
  const [view, setView] = useState<'tables' | 'room'>('tables')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [confirm, setConfirm] = useState<{ confirm: Confirm; run: () => void } | null>(null)
  const [newSeats, setNewSeats] = useState(SEATS_DEFAULT)
  const csvInput = useRef<HTMLInputElement>(null)
  const selected = plan.guests.find((g) => g.id === selectedId) ?? null

  const update = (next: SeatingPlan) => {
    setNotice(null)
    change(next)
  }

  const move = (m: Move) => {
    const result = applyMove(plan, m)
    if (result.ok) update(result.plan)
    else setNotice({ tone: 'error', text: moveErrorText(plan, m, result.error) })
  }

  const askRemoveTable = (tableId: string) => {
    const table = findTable(plan, tableId)
    if (!table) return
    const seated = guestsAt(plan, tableId).length
    if (seated === 0) return update(removeTable(plan, tableId))
    setConfirm({
      confirm: {
        title: fmt(sp.removeTableTitle, { name: table.name }),
        body: fmt(sp.removeTableBody, { n: seated }),
        ok: sp.removeTable,
        danger: true,
      },
      run: () => update(removeTable(plan, tableId)),
    })
  }

  const resizeTable = (tableId: string, seats: number) => {
    const result = setTableSeats(plan, tableId, seats)
    if (result.ok) return update(result.plan)
    const table = findTable(plan, tableId)
    setNotice({
      tone: 'error',
      text: fmt(sp.tooManyToShrink, { table: table?.name ?? '', n: guestsAt(plan, tableId).length }),
    })
  }

  const askRemoveGuest = (guestId: string, name: string) =>
    setConfirm({
      confirm: {
        title: fmt(sp.removeGuestTitle, { name }),
        body: sp.removeGuestBody,
        ok: sp.removeGuest,
        danger: true,
      },
      run: () => {
        setSelectedId(null)
        update(removeGuest(plan, guestId))
      },
    })

  const addNames = (names: string[]) => {
    update(addGuests(plan, names, newId))
    if (names.length > 1) setNotice({ tone: 'ok', text: fmt(sp.addedGuests, { n: names.length }) })
  }

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([planToCsv(plan)], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'seating.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const readCsv = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const result = importCsv(plan, await file.text(), newId)
    if (result.added === 0) return setNotice({ tone: 'error', text: sp.importEmpty })
    update(result.plan)
    const skipped = result.unplaced > 0 ? ` ${fmt(sp.importSkipped, { n: result.unplaced })}` : ''
    setNotice({ tone: 'ok', text: fmt(sp.importedCsv, { n: result.added, seated: result.seated }) + skipped })
  }

  return (
    <div className="sp">
      <header className="sp-bar">
        <h2 className="admin-card__title sp-bar__title">{sp.title}</h2>
        <SaveStatus save={sync.save} dirty={sync.dirty} onRetry={sync.retry} />
        <div className="sp-views" role="group" aria-label={sp.title}>
          <button type="button" aria-pressed={view === 'tables'} onClick={() => setView('tables')}>
            {sp.viewTables}
          </button>
          <button type="button" aria-pressed={view === 'room'} onClick={() => setView('room')}>
            {sp.viewRoom}
          </button>
        </div>
        <div className="sp-row sp-row--wrap sp-bar__tools">
          <label className="sp-inline">
            {sp.seatsPerTable}
            <select className="sp-select" value={newSeats} onChange={(e) => setNewSeats(Number(e.target.value))}>
              {Array.from({ length: SEATS_MAX - SEATS_MIN + 1 }, (_, i) => SEATS_MIN + i).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="admin-btn admin-btn--primary"
            onClick={() => update(addTable(plan, newId(), newSeats))}
          >
            {sp.addTable}
          </button>
          <button type="button" className="admin-btn admin-btn--quiet" onClick={exportCsv}>
            {sp.exportCsv}
          </button>
          <button type="button" className="admin-btn admin-btn--quiet" onClick={() => csvInput.current?.click()}>
            {sp.importCsv}
          </button>
          <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={(e) => void readCsv(e)} />
        </div>
      </header>

      {sync.save.kind === 'conflict' && (
        <div className="admin-alert admin-alert--error sp-conflict" role="alert">
          <span>
            <b>{sp.conflictTitle}</b> {sp.conflictBody}
          </span>
          <button type="button" className="admin-btn admin-btn--small admin-btn--outline" onClick={sync.loadTheirs}>
            {sp.loadTheirs}
          </button>
          <button type="button" className="admin-btn admin-btn--small admin-btn--danger" onClick={sync.keepMine}>
            {sp.keepMine}
          </button>
        </div>
      )}
      {notice && (
        <p className={`admin-alert admin-alert--${notice.tone}`} role={notice.tone === 'error' ? 'alert' : 'status'}>
          <span>{notice.text}</span>
          <button type="button" className="admin-alert__close" aria-label="Close" onClick={() => setNotice(null)}>
            ×
          </button>
        </p>
      )}

      {view === 'tables' ? (
        <TablesView
          plan={plan}
          query={query}
          selectedId={selectedId}
          onQuery={setQuery}
          onSelect={setSelectedId}
          onAdd={addNames}
          onMove={move}
          onRename={(tableId, name) => update(renameTable(plan, tableId, name))}
          onSeats={resizeTable}
          onRemoveTable={askRemoveTable}
          editor={
            selected && (
              <GuestEditor
                plan={plan}
                guest={selected}
                onSave={(edit) => update(updateGuest(plan, selected.id, edit))}
                onMoveToTable={(tableId) => move({ kind: 'to-table', guestId: selected.id, tableId })}
                onUnseat={() => move({ kind: 'unseat', guestId: selected.id })}
                onRemove={() => askRemoveGuest(selected.id, selected.name)}
                onClose={() => setSelectedId(null)}
              />
            )
          }
        />
      ) : (
        <RoomView plan={plan} onChange={update} newId={newId} />
      )}

      {confirm && (
        <ConfirmDialog
          confirm={confirm.confirm}
          onCancel={() => setConfirm(null)}
          onOk={() => {
            confirm.run()
            setConfirm(null)
          }}
        />
      )}
    </div>
  )
}

function SaveStatus({ save, dirty, onRetry }: { save: SaveState; dirty: boolean; onRetry: () => void }) {
  switch (save.kind) {
    case 'idle':
      return (
        <span className={`sp-save ${dirty ? '' : 'sp-save--ok'}`} role="status" data-testid="save-status">
          {dirty ? sp.unsaved : sp.saved}
        </span>
      )
    case 'saving':
      return (
        <span className="sp-save" role="status" data-testid="save-status">
          {sp.saving}
        </span>
      )
    case 'failed':
      return (
        <span className="sp-save sp-save--error" role="alert" data-testid="save-status">
          {save.text}{' '}
          <button type="button" className="admin-btn admin-btn--small admin-btn--outline" onClick={onRetry}>
            {sp.retry}
          </button>
        </span>
      )
    case 'conflict':
      return (
        <span className="sp-save sp-save--error" data-testid="save-status">
          {sp.conflictTitle}
        </span>
      )
    default: {
      const _exhaustive: never = save
      return _exhaustive
    }
  }
}

function moveErrorText(plan: SeatingPlan, move: Move, error: MoveError): string {
  switch (error) {
    case 'table-full': {
      const tableId = move.kind === 'unseat' ? '' : move.tableId
      return fmt(sp.tableFull, { table: findTable(plan, tableId)?.name ?? '' })
    }
    case 'no-guest':
    case 'no-table':
    case 'no-seat':
      return sp.errInvalid
    default: {
      const _exhaustive: never = error
      return _exhaustive
    }
  }
}
