import { useState, type FormEvent } from 'react'
import type { AdminToken } from '../../../../shared/protocol'
import type { GameSocket } from '../../live/socket'
import { login, type LoginError } from './live'
import { s } from './strings'
import './login.css'

const ERROR_TEXT: Record<LoginError, string> = {
  'wrong-password': s.errWrongPassword,
  locked: s.errLocked,
  'no-server': s.errNoServer,
  'session-ended': s.errSessionEnded,
}

export function Login({
  socket,
  initialError,
  onToken,
}: {
  socket: GameSocket
  initialError: LoginError | null
  onToken: (token: AdminToken) => void
}) {
  const [password, setPassword] = useState('')
  const [steps, setSteps] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<LoginError | null>(initialError)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || password === '') return
    setBusy(true)
    setError(null)
    const res = await login(socket, password)
    setBusy(false)
    if (res.ok) onToken(res.token)
    else {
      setError(res.error)
      setPassword('')
    }
  }

  return (
    <div className="admin admin-splash">
      <form className="admin-login" onSubmit={submit}>
        <span className="admin-login__mark" aria-hidden="true" />
        <h1>{s.loginTitle}</h1>
        <p className="admin-muted">{s.loginLead}</p>
        <label className="admin-field">
          <span>{s.passwordLabel}</span>
          <input
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            readOnly={busy}
            aria-invalid={error !== null}
            aria-describedby={error ? 'admin-login-error' : undefined}
          />
        </label>
        {error && (
          <p id="admin-login-error" className="admin-alert admin-alert--error" role="alert">
            {ERROR_TEXT[error]}
          </p>
        )}
        <button type="submit" className="admin-btn admin-btn--primary" disabled={busy || password === ''}>
          {busy ? s.loggingIn : s.loginButton}
        </button>
        <details className="admin-password-help">
          <summary>{s.passwordHelp}</summary>
          <p>{s.passwordReminder}</p>
          <select aria-label={s.chooseSetup} value={steps} onChange={(event) => setSteps(event.target.value)}>
            <option value="">{s.chooseSetup}</option>
            {s.passwordSetup.map(([setup, instructions]) => (
              <option key={setup} value={instructions}>
                {setup}
              </option>
            ))}
          </select>
          <p aria-live="polite">{steps}</p>
        </details>
      </form>
    </div>
  )
}
