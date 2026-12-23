import { describe, expect, it } from 'vitest'
import { accessOf, isRepOnlyScreen, shellView } from '../src/data/access'

describe('access rules', () => {
  it('a real session is a rep, even with a stale guest flag', () => {
    expect(accessOf(true, true)).toEqual({ isRep: true, isGuest: false, canSeeCerts: true, canUseSpeed: true })
    expect(accessOf(true, false)).toEqual({ isRep: true, isGuest: false, canSeeCerts: true, canUseSpeed: true })
  })
  it('guest only counts when nobody is signed in', () => {
    expect(accessOf(false, true)).toEqual({ isRep: false, isGuest: true, canSeeCerts: false, canUseSpeed: true })
    expect(accessOf(false, false)).toEqual({ isRep: false, isGuest: false, canSeeCerts: false, canUseSpeed: true })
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
  it('guest mode is retired: the flag is always off, signing in and out leave it off', () => {
    AppPrefs.clearSession(); AppPrefs.clearGuest()
    expect(AppPrefs.guest.get()).toBe(false)
    AppPrefs.setSession('rep@x.com', 'tok', false)
    expect(AppPrefs.guest.get()).toBe(false)
    expect(AppPrefs.isSignedIn).toBe(true)
    AppPrefs.clearSession()
    expect(AppPrefs.guest.get()).toBe(false)
    expect(AppPrefs.isSignedIn).toBe(false)
  })

  it('role "sales" has no speed analyzer; other reps do', () => {
    expect(accessOf(true, false, 'sales').canUseSpeed).toBe(false)
    expect(accessOf(true, false, '').canUseSpeed).toBe(true)
    expect(accessOf(true, false, 'admin').canUseSpeed).toBe(true)
  })

  it('role "sales" cannot see certifications; other reps can; guests never can', () => {
    expect(accessOf(true, false, 'sales').canSeeCerts).toBe(false)
    expect(accessOf(true, false, ' Sales ').canSeeCerts).toBe(false)
    expect(accessOf(true, false, '').canSeeCerts).toBe(true)
    expect(accessOf(true, false, 'admin').canSeeCerts).toBe(true)
    expect(accessOf(false, true, '').canSeeCerts).toBe(false)
  })
})
