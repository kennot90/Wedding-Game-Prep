import { QuizLanguages } from '../../lang'
import { defaultLanguages } from '../../../../shared/quiz'
import { useEffect, useState } from 'react'
import type { AdminCommand, AdminPlayerRow, Timer } from '../../../../shared/protocol'
import { remainingMs, useNow } from '../../live/socket'
import {
  commandErrorText,
  kickConfirm,
  movesStage,
  phaseOf,
  primaryAction,
  roundStat,
  screenSwitch,
  secondaryActions,
  buttonLockKey,
  timerAction,
  tooLateToEnd,
  type Confirm,
  type ScreenSwitch,
  type SideAction,
} from './actions'
import type { Feed, SendCommand } from './live'
import { AutoRunCard } from './AutoRunCard'
import { ConfirmDialog } from './ConfirmDialog'
import { QuestionPanel } from './QuestionPanel'
import { Roster } from './Roster'
import { ScreenLinks } from './ScreenLinks'
import { fmt, s } from './strings'
import './header.css'
import './controls.css'
import './screenSwitch.css'

export type Connection = 'live' | 'reconnecting' | 'fixture'

type Feedback = { tone: 'ok' | 'error' | 'info'; text: string }

/** A command waiting for its ack, then (for phase changes) for the snapshot that shows it landed. */
type Busy = { label: string; fromKey: string; acked: boolean }

/** How long the buttons stay locked after an ack if the stage never visibly changes (kick, redo). */
const SETTLE_MS = 1500

export function HostControls({
  feed,
  connection,
  send,
  onLogout,
  openScreen,
}: {
  openScreen?: () => void
  feed: Feed
  connection: Connection
  send: SendCommand
  onLogout: (() => void) | null
}) {
  const { snapshot, offsetMs } = feed
  const { stage } = snapshot
  const key = buttonLockKey(stage, snapshot.autoStep)

  const [busy, setBusy] = useState<Busy | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [asking, setAsking] = useState<{ action: SideAction; confirm: Confirm; fromKey: string | null } | null>(null)

  // Release the lock once the server's snapshot shows the phase changed, or after a short settle.
  useEffect(() => {
    if (!busy?.acked) return
    if (busy.fromKey !== key) {
      setBusy(null)
      return
    }
    const id = window.setTimeout(() => setBusy(null), SETTLE_MS)
    return () => window.clearTimeout(id)
  }, [busy, key])

  // A confirmation is about the phase it was opened in. If the timer ran out meanwhile, `next`
  // would now mean something else, so close the dialog rather than act on a stale question.
  useEffect(() => {
    if (asking?.fromKey != null && asking.fromKey !== key) {
      setAsking(null)
      setFeedback({ tone: 'info', text: s.movedOn })
    }
  }, [asking, key])

  useEffect(() => {
    if (feedback?.tone !== 'ok') return
    const id = window.setTimeout(() => setFeedback(null), 4000)
    return () => window.clearTimeout(id)
  }, [feedback])

  const offline = connection === 'reconnecting'
  const locked = busy !== null || offline

  const run = async (action: SideAction) => {
    if (locked) return
    if (action.command.type === 'next' && tooLateToEnd(stage, offsetMs, Date.now())) {
      setFeedback({ tone: 'info', text: s.tooLateToEnd })
      return
    }
    const fromKey = key
    setBusy({ label: action.label, fromKey, acked: false })
    setFeedback(null)
    const res = await send(action.command)
    if (!res.ok) {
      setBusy(null)
      setFeedback({ tone: 'error', text: fmt(s.failed, { what: action.label, error: commandErrorText(res.error) }) })
      return
    }
    setBusy(movesStage(action.command) ? { label: action.label, fromKey, acked: true } : null)
    setFeedback(
      connection === 'fixture' && !openScreen
        ? { tone: 'info', text: fmt(s.fixtureSent, { what: action.label }) }
        : { tone: 'ok', text: fmt(s.done, { what: action.label }) },
    )
  }

  /** `phaseBound`: the action means something only in the current phase (everything but kick). */
  const request = (action: SideAction, phaseBound = true) => {
    if (locked) return
    if (action.confirm) setAsking({ action, confirm: action.confirm, fromKey: phaseBound ? key : null })
    else void run(action)
  }

  const kick = (row: AdminPlayerRow) =>
    request(
      { command: { type: 'kick', playerId: row.id }, label: `${s.kick} ${row.name}`, confirm: kickConfirm(row.name) },
      false,
    )

  const primary = primaryAction(snapshot)
  const timer = timerAction(stage, snapshot.autoStep)
  const secondary = secondaryActions(stage, snapshot.rounds)
  const phase = phaseOf(stage, snapshot.autoStep)
  const paused = stage.name === 'question' && stage.timer.kind === 'paused'
  const autoPaused = stage.name !== 'question' && snapshot.autoStep?.kind === 'paused'
  const answered = stage.name === 'question' || stage.name === 'reveal' ? stage.answered : null
  const busyLabel = (label: string) => (busy?.label === label && !busy.acked ? s.sending : label)

  return (
    <div className="admin">
      <header className="admin-head">
        <div className="admin-head__bar">
          <div className="admin-head__brand">
            <span className="admin-head__mark" aria-hidden="true" />
            <span className="admin-head__title">{s.pageTitle}</span>
          </div>
          <div className="admin-head__room">
            <span className="admin-label">{s.room}</span>
            <strong>{snapshot.room}</strong>
          </div>
          <span className={`admin-phase admin-phase--${phase.tone}`}>{phase.label}</span>
          <ConnectionPill connection={connection} />
          {onLogout && (
            <button type="button" className="admin-btn admin-btn--quiet admin-head__logout" onClick={onLogout}>
              {s.logout}
            </button>
          )}
        </div>
        <dl className="admin-stats">
          <Stat {...roundStat(stage, snapshot.rounds)} />
          <div className={`admin-stat admin-stat--time${paused ? ' is-paused' : ''}`}>
            <dt>{s.timeLeft}</dt>
            <dd>
              {stage.name === 'question' ? (
                <Countdown timer={stage.timer} offsetMs={offsetMs} limitSec={stage.question.timeLimitSec} />
              ) : (
                '–'
              )}
            </dd>
          </div>
          <Stat label={s.answered} value={answered === null ? '–' : `${answered} / ${snapshot.players}`} />
          <Stat label={s.online} value={`${snapshot.connected} / ${snapshot.players}`} />
        </dl>
      </header>

      <main className="admin-grid">
        <div className="admin-col">
          <ScreenSwitchCard
            control={screenSwitch(stage, snapshot.screen)}
            disabled={locked}
            sending={busy && !busy.acked ? busy.label : null}
            onShow={(command, label) => request({ command, label, confirm: null })}
          />
          <section className="admin-card admin-controls" aria-labelledby="admin-next-step">
            <h2 id="admin-next-step" className="admin-eyebrow">
              {s.nextStep}
            </h2>
            {paused && <p className="admin-paused">{s.timerPausedBanner}</p>}
            {autoPaused && <p className="admin-paused">{s.autoPausedBanner}</p>}
            <div className="admin-dock">
              {feedback && <FeedbackLine feedback={feedback} onDismiss={() => setFeedback(null)} />}
              <div className="admin-dock__buttons">
                {primary.kind === 'command' ? (
                  <button
                    type="button"
                    className="admin-btn admin-btn--primary admin-btn--hero"
                    disabled={locked}
                    onClick={() =>
                      request({
                        command: primary.command,
                        label: primary.label,
                        confirm: openScreen && primary.command.type === 'start' ? null : primary.confirm,
                      })
                    }
                  >
                    {busyLabel(primary.label)}
                  </button>
                ) : (
                  <p className="admin-done">{primary.label}</p>
                )}
                {timer && (
                  <button
                    type="button"
                    className={`admin-btn admin-btn--hero ${timer.command.type === 'resume' ? 'admin-btn--go' : 'admin-btn--outline'}`}
                    disabled={locked}
                    onClick={() => request(timer)}
                  >
                    {busyLabel(timer.label)}
                  </button>
                )}
              </div>
            </div>
            <p className="admin-hint">
              {openScreen && stage.name === 'lobby' && snapshot.players > 0
                ? 'Start game to play as the guest you joined with.'
                : primary.hint}
            </p>
            {secondary.length > 0 && (
              <div className="admin-secondary">
                <h3 className="admin-label">{s.moreActions}</h3>
                <div className="admin-secondary__row">
                  {secondary.map((a) => (
                    <button
                      key={a.command.type}
                      type="button"
                      className="admin-btn admin-btn--danger-outline"
                      disabled={locked}
                      onClick={() => request(a)}
                    >
                      {busyLabel(a.label)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          <AutoRunCard snapshot={snapshot} offsetMs={offsetMs} send={send} disabled={offline} />
          <QuizLanguages.Provider value={snapshot.languages ?? defaultLanguages}>
            <QuestionPanel stage={stage} upcoming={snapshot.upcoming} rounds={snapshot.rounds} />
          </QuizLanguages.Provider>
          <ScreenLinks preview={openScreen} joinUrl={snapshot.joinUrl} fixture={connection === 'fixture'} />
        </div>

        <Roster roster={snapshot.roster} stage={stage} onKick={kick} disabled={locked} />
      </main>

      {asking && (
        <ConfirmDialog
          confirm={asking.confirm}
          onCancel={() => setAsking(null)}
          onOk={() => {
            setAsking(null)
            void run(asking.action)
          }}
        />
      )}
    </div>
  )
}

function ScreenSwitchCard({
  control,
  disabled,
  sending,
  onShow,
}: {
  control: ScreenSwitch
  disabled: boolean
  /** The label of the command awaiting its ack, if any. */
  sending: string | null
  onShow: (command: AdminCommand, label: string) => void
}) {
  const current = control.kind === 'switchable' ? control.current : 'game'
  const options = [
    { mode: 'welcome', label: s.screenWelcome, command: { type: 'show-welcome' }, action: s.showWelcome },
    { mode: 'game', label: control.gameLabel, command: { type: 'show-game' }, action: s.showGame },
  ] as const
  return (
    <section className="admin-card admin-screen" aria-labelledby="admin-screen-title">
      <div className="admin-screen__row">
        <h2 id="admin-screen-title" className="admin-screen__title">
          {s.screenTitle}
        </h2>
        <div className="admin-screen__switch" role="group" aria-labelledby="admin-screen-title">
          {options.map((o) => (
            <button
              key={o.mode}
              type="button"
              className="admin-screen__option"
              aria-pressed={current === o.mode}
              disabled={disabled || control.kind === 'locked'}
              onClick={() => current !== o.mode && onShow(o.command, o.action)}
            >
              {sending === o.action ? s.sending : o.label}
            </button>
          ))}
        </div>
      </div>
      <p className="admin-hint">{control.hint}</p>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="admin-stat">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function ConnectionPill({ connection }: { connection: Connection }) {
  const text = { live: s.connLive, reconnecting: s.connReconnecting, fixture: s.connFixture }[connection]
  return (
    <span className={`admin-conn admin-conn--${connection}`} role="status">
      <span className="admin-conn__dot" aria-hidden="true" />
      {text}
    </span>
  )
}

/** Its own component so only the clock re-renders five times a second, not the roster. */
function Countdown({ timer, offsetMs, limitSec }: { timer: Timer; offsetMs: number; limitSec: number }) {
  const now = useNow(timer.kind === 'running')
  const ms = remainingMs(timer, offsetMs, now)
  const secs = Math.ceil(ms / 1000)
  const fraction = Math.min(ms / (limitSec * 1000), 1)
  return (
    <span className={`admin-countdown${secs <= 5 && timer.kind === 'running' ? ' is-low' : ''}`}>
      <span className="admin-countdown__text">{`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`}</span>
      <span className="admin-countdown__track" aria-hidden="true">
        <span className="admin-countdown__fill" style={{ transform: `scaleX(${fraction})` }} />
      </span>
    </span>
  )
}

function FeedbackLine({ feedback, onDismiss }: { feedback: Feedback; onDismiss: () => void }) {
  return (
    <div className={`admin-alert admin-alert--${feedback.tone}`} role={feedback.tone === 'error' ? 'alert' : 'status'}>
      <span>{feedback.text}</span>
      {feedback.tone !== 'ok' && (
        <button type="button" className="admin-alert__close" onClick={onDismiss} aria-label={s.dismiss}>
          ×
        </button>
      )}
    </div>
  )
}
