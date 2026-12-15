// Port of MotorArt.kt: drawMotor (canvas art), SpinningMotor, MotorSelector, MotorTile.
//
// Used by (Android): UnifiedDashboard only.
//   - SpinningMotor(bladeCount = state.dryerBladeCount, style = style of the selected DRYER_MOTORS key (BLDC when "other"),
//       displayedValue = state.displayedValue, running = state.isRunning, Modifier.size(250.dp))      [mode != DRYER branch]
//   - SpinningMotor(3, MotorStyle.ROTOR, state.displayedValue, state.isRunning, Modifier.size(230.dp)) [DRYER branch]
//   - MotorSelector(state.dryerBladeCount, selectedKey, onSelect, state.lastHz, state.isRunning)
// The art is SVG: the geometry is static and only the rotating <g> gets a new transform every frame (no React re-render).
import { useEffect, useRef, useState } from 'react'
import {
  DRYER_MOTORS, GRAY, MAX_BLADES, MIN_BLADES, MotorStyle, bladeCountFromRpm, isValidBladeCount, keyForBladeCount, motorPlan, spinDegPerSec,
} from '../data/blades'
import { Brand, Dialog } from './Common'
import { t } from './i18n'
import './MotorArt.css'

export { DRYER_MOTORS, motorStyleForKey, spinDegPerSec } from '../data/blades'
export type { DryerMotor, MotorStyle } from '../data/blades'

/** SpinningMotor's default color: Brand.Cyan at 16 % alpha. */
const DEFAULT_ALPHA = 0.16
const R = 48 // drawMotor: radius = half of the side * 0.96 -> 100 * 0.96 / 2 in the 100 x 100 view box

export interface MotorArtProps {
  bladeCount: number
  style: MotorStyle
  /** CSS color (#RRGGBB) of the art. Default Brand.Cyan. */
  color?: string
  /** Alpha of [color]. Default 0.16 (SpinningMotor) - the tiles use 1. */
  alpha?: number
  /** Rotation of the moving part in degrees (clockwise). */
  angle?: number
  /** Side in CSS px. Omit to fill the parent. */
  size?: number
  className?: string
}

/** Static drawing of a motor (drawMotor). The moving part carries `data-rot` so SpinningMotor can rotate it. */
export function MotorArt({ bladeCount, style, color = Brand.Cyan, alpha = DEFAULT_ALPHA, angle = 0, size, className }: MotorArtProps) {
  return <MotorSvg bladeCount={bladeCount} style={style} color={color} alpha={alpha} angle={angle} size={size} className={className} />
}

function MotorSvg({ bladeCount, style, color, alpha, angle, size, className, rotRef }: Required<Pick<MotorArtProps, 'bladeCount' | 'style' | 'color' | 'alpha' | 'angle'>> & {
  size?: number; className?: string; rotRef?: React.Ref<SVGGElement>
}) {
  const plan = motorPlan(style, bladeCount, R)
  const dim = size == null ? '100%' : size
  return (
    <svg className={'motor-art' + (className ? ' ' + className : '')} viewBox="-50 -50 100 100" width={dim} height={dim} aria-hidden="true" focusable="false">
      {plan.rings.map((r, i) => <circle key={'r' + i} r={r.r} fill="none" stroke={color} strokeOpacity={alpha * r.alpha} strokeWidth={r.width} />)}
      {plan.arcs.map((a, i) => <path key={'a' + i} d={a.d} fill="none" stroke={color} strokeOpacity={alpha * a.alpha} strokeWidth={a.width} />)}
      <g ref={rotRef} transform={`rotate(${angle})`}>
        {plan.blades.map((d, i) => <path key={'b' + i} d={d} fill={color} fillOpacity={alpha} />)}
        {plan.spokes.map((s, i) => <path key={'s' + i} d={s.d} fill="none" stroke={color} strokeOpacity={alpha} strokeWidth={s.width} />)}
        {plan.discs.map((d, i) => <circle key={'d' + i} r={d.r} fill={color} fillOpacity={alpha * d.alpha} />)}
        {plan.hub > 0 && <circle r={plan.hub} fill="#000" fillOpacity={0.6} />}
      </g>
      {plan.topRing && <circle r={plan.topRing.r} fill="none" stroke={color} strokeOpacity={alpha * plan.topRing.alpha} strokeWidth={plan.topRing.width} />}
    </svg>
  )
}

export interface SpinningMotorProps {
  bladeCount: number
  style: MotorStyle
  /** UnifiedState.displayedValue (RPM). */
  displayedValue: number
  /** Spins only while true. */
  running: boolean
  size?: number
  color?: string
  alpha?: number
  className?: string
}

/**
 * SpinningMotor: the motor art turning at `spinDegPerSec(running, displayedValue)`; when stopped it keeps its last angle.
 * The angle advances by dt * degPerSec every animation frame, wrapped at 360 (MotorArtKt$SpinningMotor$1$1).
 */
export function SpinningMotor({ bladeCount, style, displayedValue, running, size, color = Brand.Cyan, alpha = DEFAULT_ALPHA, className }: SpinningMotorProps) {
  const rot = useRef<SVGGElement>(null)
  const angle = useRef(0)
  const degPerSec = spinDegPerSec(running, displayedValue)
  useEffect(() => {
    if (degPerSec === 0) return
    let last = 0
    let raf = 0
    const frame = (now: number) => {
      if (last !== 0) angle.current = (angle.current + ((now - last) * degPerSec) / 1000) % 360
      last = now
      rot.current?.setAttribute('transform', `rotate(${angle.current.toFixed(2)})`)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [degPerSec])
  return <MotorSvg bladeCount={bladeCount} style={style} color={color} alpha={alpha} angle={angle.current} size={size} className={className} rotRef={rot} />
}

// ---------------------------------------------------------------- selector

/** MotorTile: one motor choice (92 dp wide, 52 dp art, label, "N blades"). */
function MotorTile({ label, blades, style, selected, onClick }: { label: string; blades: number | null; style: MotorStyle; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" className={'motor-tile' + (selected ? ' on' : '')} onClick={onClick}>
      <MotorArt bladeCount={blades ?? 11} style={style} color={selected ? Brand.Cyan : GRAY} alpha={1} size={52} />
      <span className="motor-tile-label">{label}</span>
      <span className="motor-tile-count">{blades != null ? `${blades} ${t('blades')}` : '?'}</span>
    </button>
  )
}

export interface MotorSelectorProps {
  /** The blade count in use (UnifiedState.dryerBladeCount). */
  bladeCount: number
  /** Key of the selected tile: a DRYER_MOTORS key or "other". */
  selectedKey: string
  /** (key, blades) - called with "other" when the user steps / types a custom count. */
  onSelect: (key: string, blades: number) => void
  /** Last fan tone heard, Hz (UnifiedState.lastHz). */
  lastHz: number
  running: boolean
}

/** "DRYER MOTOR" tiles + OTHER with - / + stepper + the "FIND BLADE COUNT" dialog. */
export function MotorSelector({ bladeCount, selectedKey, onSelect, lastHz, running }: MotorSelectorProps) {
  const [showFinder, setShowFinder] = useState(false)
  const other = selectedKey === 'other'
  return (
    <div className="motor-sel">
      <div className="motor-sel-title">{t('DRYER MOTOR')}</div>
      <div className="motor-sel-row">
        {DRYER_MOTORS.map(m => (
          <MotorTile key={m.key} label={m.label} blades={m.blades} style={m.style} selected={selectedKey === m.key} onClick={() => onSelect(m.key, m.blades)} />
        ))}
        <MotorTile label={t('OTHER')} blades={other ? bladeCount : null} style="BLDC" selected={other} onClick={() => onSelect('other', bladeCount)} />
      </div>
      {other && (
        <div className="motor-sel-step">
          <button type="button" className="motor-step-btn" onClick={() => onSelect('other', Math.max(bladeCount - 1, MIN_BLADES))}>−</button>
          <span className="motor-step-text">{bladeCount} {t('blades')}</span>
          <button type="button" className="motor-step-btn" onClick={() => onSelect('other', Math.min(bladeCount + 1, MAX_BLADES))}>+</button>
        </div>
      )}
      <button type="button" className="motor-find-btn" onClick={() => setShowFinder(true)}>{t("Don't know the blades? FIND BLADE COUNT")}</button>
      {showFinder && (
        <BladeCountFinder lastHz={lastHz} running={running} onClose={() => setShowFinder(false)} onUse={(blades) => { onSelect(keyForBladeCount(blades), blades); setShowFinder(false) }} />
      )}
    </div>
  )
}

/** The AlertDialog of MotorSelector: type the known RPM, the app divides the fan tone it hears by it. */
function BladeCountFinder({ lastHz, running, onClose, onUse }: { lastHz: number; running: boolean; onClose: () => void; onUse: (blades: number) => void }) {
  const [text, setText] = useState('')
  const blades = bladeCountFromRpm(text, lastHz)
  const ok = isValidBladeCount(blades)
  // jadx prints the running test the wrong way round; the message itself ("press START with the dryer running") says
  // the result is shown while the dryer is being listened to and a tone was heard.
  let message: string
  if (!running || !(lastHz > 0)) message = t('Waiting for a steady fan tone: press START with the dryer running.')
  else if (blades == null) message = `${t('Fan tone heard')}: ${Math.round(lastHz)} Hz`
  else if (ok) message = `${t('Fan tone heard')}: ${Math.round(lastHz)} Hz → ${blades} ${t('blades')}`
  else message = t("That doesn't look right: check the speed you typed.")
  return (
    <Dialog onClose={onClose}>
      <div className="col motor-dialog">
        <div className="motor-dialog-title">{t('Find the blade count')}</div>
        <div className="motor-dialog-text">
          {t('1. Run a dryer whose speed you know (spec sheet or a tachometer) and press START.')}
          {'\n'}
          {t('2. Type that speed. The app divides the fan tone it hears by it.')}
        </div>
        <div className="field motor-dialog-field">
          <label>{t('Known speed (RPM)')}</label>
          <input className="input" type="text" inputMode="numeric" value={text} onChange={e => setText(e.target.value.slice(0, 7))} />
        </div>
        <div className="motor-dialog-msg">{message}</div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
          <button type="button" className="btn btn-text" style={{ color: Brand.Cyan }} onClick={onClose}>{t('CANCEL')}</button>
          <button type="button" className="btn btn-text" style={{ color: Brand.Cyan }} disabled={!ok}
            onClick={() => { if (blades != null) onUse(blades) }}>{t('USE') + (blades != null ? ' ' + blades : '')}</button>
        </div>
      </div>
    </Dialog>
  )
}
