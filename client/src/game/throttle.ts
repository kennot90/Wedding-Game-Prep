/**
 * Sends at most one value per `intervalMs`: the first immediately, then the latest one at the end of
 * each window. A dragged pin streams many moves; the server only needs the latest one.
 */
export interface Throttle<T> {
  push(value: T): void
  /** Drops a pending value, e.g. when Confirm sends the answer itself or the question ends. */
  cancel(): void
}

export function createThrottle<T>(send: (value: T) => void, intervalMs: number): Throttle<T> {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: { value: T } | null = null

  function openWindow() {
    timer = setTimeout(() => {
      timer = null
      if (!pending) return
      const { value } = pending
      pending = null
      send(value)
      openWindow()
    }, intervalMs)
  }

  return {
    push(value) {
      if (timer === null) {
        send(value)
        openWindow()
      } else {
        pending = { value }
      }
    },
    cancel() {
      if (timer !== null) clearTimeout(timer)
      timer = null
      pending = null
    },
  }
}
