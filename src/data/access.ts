import { AppPrefs } from './prefs'
import { useStore } from './store'

/** Who is using the app: a rep with a real session, a guest, or nobody yet (login screen). */
export interface Access { isRep: boolean; isGuest: boolean; /** False for guests and for reps whose Role is "sales". */ canSeeCerts: boolean; /** False for the "sales" role: no Speed analyzer. */ canUseSpeed: boolean }

/** Roles from the Users tab that may not see certifications / certificates / test reports. */
const NO_CERT_ROLES: ReadonlySet<string> = new Set(['sales'])
/** Roles without the Speed analyzer. */
const NO_SPEED_ROLES: ReadonlySet<string> = new Set(['sales'])

/** Pure rule: a real session always wins; the guest flag only counts when nobody is signed in. */
export function accessOf(signedIn: boolean, guest: boolean, role = ''): Access {
  return { isRep: signedIn, isGuest: !signedIn && guest, canSeeCerts: signedIn && !NO_CERT_ROLES.has(role.trim().toLowerCase()),
    canUseSpeed: !NO_SPEED_ROLES.has(role.trim().toLowerCase()) }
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
/** Screens hidden from roles without the Speed analyzer (a deep link to #/speed is blocked too). */
export function isSpeedScreen(kind: string): boolean { return kind === 'SpeedTool' }

/** `{ isRep, isGuest, canSeeCerts }` for the current user. Hide rep-only UI when `!isRep`. */
export function useAccess(): Access {
  const user = useStore(AppPrefs.sessionUser), token = useStore(AppPrefs.sessionToken), guest = useStore(AppPrefs.guest), role = useStore(AppPrefs.role)
  return accessOf(user !== '' && token !== '', guest, role)
}
