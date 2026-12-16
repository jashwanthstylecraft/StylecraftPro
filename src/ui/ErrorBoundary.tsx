import { Component, ReactNode } from 'react'
import { t } from './i18n'
import { isChunkError, reloadForNewVersion } from './lazyRetry'

type State = { failed: boolean; stale: boolean; updating: boolean }

/** Last-resort screen: a crash in any screen shows this instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false, stale: false, updating: false }

  static getDerivedStateFromError(error: unknown): Partial<State> { return { failed: true, stale: isChunkError(error) } }

  componentDidCatch(error: unknown) {
    // A screen file that is gone means this tab runs an old version: load the new one instead of showing an error.
    if (isChunkError(error) && reloadForNewVersion()) { this.setState({ updating: true }); return }
    // Kept on this device; App sends it to the team sheet ("Crashes" tab) the next time a rep is signed in and online.
    try { localStorage.setItem('last_crash', JSON.stringify({ at: new Date().toISOString(), message: String((error as Error)?.message ?? error), stack: String((error as Error)?.stack ?? '').slice(0, 2000), screen: location.hash })) } catch { /* storage unavailable */ }
    console.error(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    const box = { position: 'fixed', inset: 0, background: '#000', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center' } as const
    if (this.state.updating) {
      return <div style={box}><div style={{ fontSize: 18, fontWeight: 900, letterSpacing: 2 }}>{t('Updating to the latest version...')}</div></div>
    }
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false
    const title = this.state.stale ? (offline ? t('No connection') : t('A new version is ready')) : t('Something went wrong')
    const body = this.state.stale
      ? (offline ? t('This screen needs an internet connection the first time you open it. Connect and try again.') : t('Reload to get the latest version. Your saved leads and settings are safe.'))
      : t('Your saved leads and settings are safe. Reload to continue.')
    return (
      <div style={box}>
        <div style={{ fontSize: 20, fontWeight: 900, letterSpacing: 2 }}>{title}</div>
        <div style={{ color: '#9E9E9E', fontSize: 14, maxWidth: 360 }}>{body}</div>
        <button onClick={() => window.location.reload()}
          style={{ background: '#00E5FF', color: '#000', border: 0, borderRadius: 12, padding: '12px 28px', fontWeight: 900, letterSpacing: 1, fontSize: 14, cursor: 'pointer' }}>
          {t('RELOAD')}
        </button>
      </div>
    )
  }
}
