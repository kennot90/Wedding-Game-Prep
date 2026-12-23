import { useEffect, useRef } from 'react'
import type { Confirm } from './actions'
import { s } from './strings'

/** Every destructive action goes through this. */
export function ConfirmDialog({
  confirm,
  onCancel,
  onOk,
}: {
  confirm: Confirm
  onCancel: () => void
  onOk: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="admin-dialog"
      aria-labelledby="admin-dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="admin-dialog__body">
        <h2 id="admin-dialog-title">{confirm.title}</h2>
        <p>{confirm.body}</p>
        <div className="admin-dialog__actions">
          {/* Cancel takes focus, so a stray Enter never confirms. */}
          <button type="button" className="admin-btn admin-btn--outline" autoFocus onClick={onCancel}>
            {s.cancel}
          </button>
          <button
            type="button"
            className={`admin-btn ${confirm.danger ? 'admin-btn--danger' : 'admin-btn--primary'}`}
            onClick={onOk}
          >
            {confirm.ok}
          </button>
        </div>
      </div>
    </dialog>
  )
}
