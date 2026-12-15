import './intro.css'
import { assetUrl } from '../data/repository'
import { t, useLang } from './i18n'
import { IntroMap } from './WorldDots'

/**
 * Opening animation (IntroOverlay.kt, v3.8): a dot-matrix world map draws in, red routes arc out of Miami to eleven
 * cities, then the white Stylecraft wordmark fades in with a scanner sweep and the tagline. Tap anywhere to skip.
 */
export function IntroOverlay({ leaving = false, onSkip }: { leaving?: boolean; onSkip?: () => void }) {
  useLang()
  return (
    <div className={'intro intro38' + (leaving ? ' leaving' : '')} onClick={() => onSkip?.()}>
      <IntroMap />
      <div className="col intro38-col">
        <div className="intro38-logo-box">
          <img className="intro38-logo" src={assetUrl('img/logo_white.png')} alt="Stylecraft" />
          <div className="intro38-sweep" />
        </div>
        <div className="intro38-tag">{t('PRO · FIELD SALES SUITE · WORLDWIDE')}</div>
      </div>
      <div className="intro38-skip">{t('Tap to skip')}</div>
    </div>
  )
}
