import { pick } from '../../../../../shared/i18n'
import { useEffect, useRef, useState } from 'react'
import type { Quiz } from '../../../../../shared/quiz'
import { ConfirmDialog } from '../ConfirmDialog'
import { readBrowserQuiz } from './browserQuiz'
import { fmt, q } from './strings'

type ImportState = { kind: 'idle' | 'loading' | 'failed' } | { kind: 'ready'; quiz: Quiz }

export function ImportQuiz({ disabled, onImport }: { disabled: boolean; onImport: (quiz: Quiz) => void }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<ImportState>({ kind: 'idle' })
  useEffect(() => {
    if (window.location.hash !== '#browser-quiz') return
    const key = 'wedding-prep:browser-quiz'
    window.history.replaceState(window.history.state, '', '#quiz')
    try {
      const source = sessionStorage.getItem(key)
      sessionStorage.removeItem(key)
      if (!source) return setState({ kind: 'failed' })
      setState({ kind: 'ready', quiz: readBrowserQuiz(source) })
    } catch {
      setState({ kind: 'failed' })
    }
  }, [])

  async function load(file: File) {
    if (file.size > 1024 * 1024) return setState({ kind: 'failed' })
    setState({ kind: 'loading' })
    try {
      const quiz = readBrowserQuiz(await file.text())
      setState({ kind: 'ready', quiz })
    } catch {
      setState({ kind: 'failed' })
    }
  }
  return (
    <div>
      <input
        ref={fileInput}
        type="file"
        hidden
        accept=".html,.json"
        aria-label={q.importQuiz}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void load(file)
        }}
      />
      <button
        type="button"
        className="admin-btn admin-btn--outline"
        disabled={disabled || state.kind === 'loading'}
        onClick={() => fileInput.current?.click()}
      >
        {q.importQuiz}
      </button>
      {state.kind === 'failed' && (
        <p className="admin-alert admin-alert--error" role="alert">
          {q.importFailed}
        </p>
      )}
      {state.kind === 'ready' && !disabled && (
        <ConfirmDialog
          confirm={{
            title: q.importTitle,
            body: fmt(q.importBody, { name: pick('en', state.quiz.title), n: state.quiz.questions.length }),
            ok: q.importConfirm,
            danger: false,
          }}
          onCancel={() => setState({ kind: 'idle' })}
          onOk={() => {
            onImport(state.quiz)
            setState({ kind: 'idle' })
          }}
        />
      )}
    </div>
  )
}
