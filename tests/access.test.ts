import { describe, expect, it } from 'vitest'
import { accessOf, isRepOnlyScreen, shellView } from '../src/data/access'

describe('access rules', () => {
  it('a real session is a rep, even with a stale guest flag', () => {
    expect(accessOf(true, true)).toEqual({ isRep: true, isGuest: false })
    expect(accessOf(true, false)).toEqual({ isRep: true, isGuest: false })
  })
  it('guest only counts when nobody is signed in', () => {
    expect(accessOf(false, true)).toEqual({ isRep: false, isGuest: true })
    expect(accessOf(false, false)).toEqual({ isRep: false, isGuest: false })
  })
  it('shell: signed in or guest shows the app, neither shows login', () => {
    expect(shellView(false, false, false)).toBe('login')
    expect(shellView(false, true, false)).toBe('app')
    expect(shellView(true, false, false)).toBe('app')
    expect(shellView(true, false, true)).toBe('changePassword')
    expect(shellView(false, true, true)).toBe('app')
  })
  it('lead screens are rep-only, catalog screens are not', () => {
    for (const k of ['Leads', 'LeadForm']) expect(isRepOnlyScreen(k)).toBe(true)
    for (const k of ['Home', 'Catalog', 'Detail', 'Compare', 'Scanner', 'SpeedTool', 'Favorites', 'Accessories', 'Search', 'Settings', 'Benchmark']) expect(isRepOnlyScreen(k)).toBe(false)
  })
})

import { AppPrefs } from '../src/data/prefs'
describe('guest pref', () => {
  it('enterGuest sets it, signing in clears it, signing out does not bring it back', () => {
    AppPrefs.clearSession(); AppPrefs.clearGuest()
    AppPrefs.enterGuest()
    expect(AppPrefs.guest.get()).toBe(true)
    AppPrefs.setSession('rep@x.com', 'tok', false)
    expect(AppPrefs.guest.get()).toBe(false)
    expect(AppPrefs.isSignedIn).toBe(true)
    AppPrefs.clearSession()
    expect(AppPrefs.guest.get()).toBe(false)
    expect(AppPrefs.isSignedIn).toBe(false)
  })
})
