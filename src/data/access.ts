import { AppPrefs } from './prefs'
import { useStore } from './store'

/** Who is using the app: a rep with a real session, a guest, or nobody yet (login screen). */
export interface Access { isRep: boolean; isGuest: boolean }

/** Pure rule: a real session always wins; the guest flag only counts when nobody is signed in. */
export function accessOf(signedIn: boolean, guest: boolean): Access {
  return { isRep: signedIn, isGuest: !signedIn && guest }
}

/** What the app shell shows. Signed in OR guest => the app; neither => login. */
export type ShellView = 'login' | 'changePassword' | 'app'
export function shellView(signedIn: boolean, guest: boolean, mustChangePassword: boolean): ShellView {
  if (signedIn) return mustChangePassword ? 'changePassword' : 'app'
  return guest ? 'app' : 'login'
}

/** Screens only reps may open (they read or write the team sheet data). Guards in the shell use this. */
const REP_ONLY_SCREENS: ReadonlySet<string> = new Set(['Leads', 'LeadForm'])
export function isRepOnlyScreen(kind: string): boolean { return REP_ONLY_SCREENS.has(kind) }

/** `{ isRep, isGuest }` for the current user. Hide rep-only UI when `!isRep`. */
export function useAccess(): Access {
  const user = useStore(AppPrefs.sessionUser), token = useStore(AppPrefs.sessionToken), guest = useStore(AppPrefs.guest)
  return accessOf(user !== '' && token !== '', guest)
}
