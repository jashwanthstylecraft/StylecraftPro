import { AppPrefs } from '../data/prefs'
import { ScreenHeader } from '../ui/Common'
import { t, useLang } from '../ui/i18n'
import { Icon } from '../ui/icons'

/** Shown to a guest who opens a rep-only screen (a deep link, an old history entry). Never an error or a blank page. */
export function SignInRequired({ onBack }: { onBack: () => void }) {
  useLang()
  return (
    <div className="screen">
      <ScreenHeader title={t('SIGN IN')} subtitle={null} onBack={onBack} />
      <div className="scroll">
        <div className="col" style={{ alignItems: 'center', textAlign: 'center', padding: '56px 28px', gap: 16 }}>
          <Icon name="lock" size={44} color="var(--muted)" />
          <div style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>{t('Sign in to use this')}</div>
          <div className="muted" style={{ fontSize: 13 }}>{t('This part of the app is for Stylecraft sales reps. Guests can use the catalog, compare, scanner and speed analyzer.')}</div>
          <button className="btn btn-red btn-lg" style={{ minWidth: 220 }} onClick={() => AppPrefs.clearGuest()}>{t('SIGN IN')}</button>
        </div>
      </div>
    </div>
  )
}
