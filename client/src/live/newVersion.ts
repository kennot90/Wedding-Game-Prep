import { useEffect, useState } from 'react'
import { getSocket } from './socket'

// A page left open across a deploy keeps running the old code (the projector tab, guests' phones).
// After each reconnect (a deploy restarts the server) and once a minute, the page asks for the current
// index.html; if it names a different main script, a newer version is live and the page reloads itself.

const CHECK_EVERY_MS = 45_000

/** The main script an index.html loads, e.g. "/assets/index-BpwUQF70.js". Null in development, where nothing is bundled. */
export function bundleIn(html: string): string | null {
  return html.match(/<script[^>]*\bsrc="(\/assets\/[^"]+\.js)"/)?.[1] ?? null
}

function loadedBundle(): string | null {
  return bundleIn(document.head.innerHTML)
}

/** The live main script when it differs from this page's, else null. */
async function newerVersionLive(): Promise<string | null> {
  const mine = loadedBundle()
  if (!mine) return null
  try {
    const live = bundleIn(await (await fetch('/', { cache: 'no-store' })).text())
    return live !== null && live !== mine ? live : null
  } catch {
    return null
  }
}

const RELOADED_FOR_KEY = 'reloaded-for-bundle'

/** Whether to reload for `live`: once per newer bundle, so a reload that still lands on the old page cannot loop. */
export function shouldReload(live: string, reloadedFor: string | null): boolean {
  return live !== reloadedFor
}

function reloadOnceFor(live: string) {
  try {
    if (!shouldReload(live, sessionStorage.getItem(RELOADED_FOR_KEY))) return
    sessionStorage.setItem(RELOADED_FOR_KEY, live)
  } catch {
    // No session storage (old private browsing): reload anyway, as before the guard existed.
  }
  window.location.reload()
}

/** Reloads into the newer version once one is live, but only while `canReload` (never mid-question on a phone). */
export function useNewVersionReload(canReload: boolean) {
  const [waiting, setWaiting] = useState<string | null>(null)
  useEffect(() => {
    const socket = getSocket()
    const check = () => void newerVersionLive().then((live) => live && setWaiting(live))
    socket.on('connect', check)
    const id = window.setInterval(check, CHECK_EVERY_MS)
    return () => {
      socket.off('connect', check)
      window.clearInterval(id)
    }
  }, [])
  useEffect(() => {
    if (waiting && canReload) reloadOnceFor(waiting)
  }, [waiting, canReload])
}
