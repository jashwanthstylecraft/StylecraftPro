import { ComponentType, lazy } from 'react'

// Every deploy renames the screen files (app.js -> app-<hash>.js). A tab or installed app that stayed open across a deploy
// still asks for the old names, which no longer exist, and the screen fails to load. The fix is simply to load the new version.

const KEY = 'chunk_reload_at'
let reloading = false

/** True for "this screen's file could not be loaded" errors (an old version asking for a file that is gone, or no connection). */
export function isChunkError(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e)
  return /dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError|Unable to preload CSS|error loading dynamically/i.test(m)
}

/**
 * Reloads the page once to pick up the new version. Returns true when a reload is under way (or already was).
 * Not while offline, and not twice within a minute (so a real outage can never cause a reload loop).
 */
export function reloadForNewVersion(): boolean {
  if (reloading) return true
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (Date.now() - last < 60_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { /* storage unavailable: reload anyway, once per page load */ }
  reloading = true
  location.reload()
  return true
}

/** React.lazy that recovers from a missing screen file by loading the new version instead of crashing. */
export function lazyRetry<T extends ComponentType<any>>(factory: () => Promise<{ default: T }>) {
  return lazy(() => factory().catch(e => {
    if (isChunkError(e) && reloadForNewVersion()) return new Promise<never>(() => { /* stay on the loading screen while the page reloads */ })
    throw e
  }))
}
