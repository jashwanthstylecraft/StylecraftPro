// Port of BladeProfile.kt / BladePicker.kt (bladeProfile, cutterOrMaterial, shortName) and the data + maths of MotorArt.kt
// (MotorStyle, DryerMotor, DRYER_MOTORS, blade-count finder, spin speed, the drawMotor geometry). No React in here.
import type { Accessory } from './accessory'

// ---------------------------------------------------------------- colors (BladePicker.kt)

/** BladePicker.kt `Gold` = Color(0xFFF2B84B). */
export const BLADE_GOLD = '#F2B84B'
/** The orange of the "Bars are estimates ..." note = Color(0xFFFFAB40). */
export const BLADE_NOTE = '#FFAB40'
/** Compose Color.LightGray / Gray / DarkGray. */
export const LIGHT_GRAY = '#CCCCCC'
export const GRAY = '#888888'
export const DARK_GRAY = '#444444'

// ---------------------------------------------------------------- BladeProfile

/** "What this blade does best": tag + three 0..1 scores (BladeProfile data class). */
export interface BladeProfile {
  tag: string
  /** CSS color of the tag. */
  tagColor: string
  bulk: number
  fade: number
  detail: number
}

const CYAN = '#00E5FF'
const coerceIn = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
/** Kotlin substringAfter(delimiter, missingDelimiterValue). */
const substringAfter = (s: string, d: string, missing: string) => { const i = s.indexOf(d); return i < 0 ? missing : s.slice(i + d.length) }
/** Kotlin substringBefore(delimiter) (whole string when missing). */
const substringBefore = (s: string, d: string) => { const i = s.indexOf(d); return i < 0 ? s : s.slice(0, i) }

/**
 * BladePickerKt.bladeProfile(): scores are estimates derived from the blade's name, size and feature text
 * (blade type, tooth, width) - not lab measurements.
 */
export function bladeProfile(a: Accessory): BladeProfile {
  const text = `${a.name} ${a.size ?? ''} ${a.features.join(' ')}`.toLowerCase()
  const cutter = substringAfter(a.name, '&', '').toLowerCase()
  const nameLower = a.name.toLowerCase()
  const has = (s: string) => text.includes(s)

  let tag: string, tagColor: string, bulk: number, fade: number, detail: number
  if (has('foil') || nameLower.includes('cutters for') || has('shaver')) {
    tag = 'FOIL'; tagColor = '#FF80AB'; bulk = 0.1; fade = 0.95; detail = 0.6
  } else if (has('trimmer') || has('t-blade') || has('outliner') || has('gtx')) {
    tag = 'TRIMMER'; tagColor = '#FFAB40'
    if (has('precision') || has('32 mm')) { bulk = 0.2; fade = 0.5; detail = 1.0 }
    else if (has('wide') || has('41 mm')) { bulk = 0.55; fade = 0.55; detail = 0.7 }
    else { bulk = 0.35; fade = 0.5; detail = 0.85 }
  } else if (has('faper')) {
    tag = 'FAPER'; tagColor = '#B388FF'; bulk = 0.65; fade = 0.8; detail = 0.5
  } else if (nameLower.includes('fade') || has('balding') || a.name.includes('000')) {
    tag = 'FADE'; tagColor = '#69F0AE'; bulk = 0.45; fade = 0.95; detail = 0.6
  } else if (nameLower.includes('taper')) {
    tag = 'TAPER'; tagColor = '#82B1FF'; bulk = 0.8; fade = 0.55; detail = 0.4
  } else if (has('diamond cut')) {
    tag = 'DIAMOND CUT'; tagColor = CYAN; bulk = 0.85; fade = 0.5; detail = 0.4
  } else if (has('echo')) {
    tag = 'ECHO'; tagColor = CYAN; bulk = 0.65; fade = 0.7; detail = 0.5
  } else {
    tag = 'STANDARD'; tagColor = LIGHT_GRAY; bulk = 0.6; fade = 0.6; detail = 0.5
  }

  // Tooth of the cutter (the part of the name after "&"). The decompiled when-chain checks the longest phrase first.
  if (cutter.includes('slim deep tooth')) bulk += 0.08
  else if (cutter.includes('deep tooth')) { bulk += 0.12; fade -= 0.05 }
  else if (cutter.includes('shallow')) { fade += 0.05; detail += 0.05 }

  return { tag, tagColor, bulk: coerceIn(bulk, 0.05, 1), fade: coerceIn(fade, 0.05, 1), detail: coerceIn(detail, 0.05, 1) }
}

/** "Brand · cutter" line under the blade name on a picker card. */
export function cutterOrMaterial(a: Accessory): string {
  const cut = substringAfter(a.name, '&', '').split('Cutter').join('').split('"').join('').trim()
  const str = cut.length === 0 ? (a.material ?? a.size ?? '') : cut
  return `${a.brand} · ${str}`
}

/** Blade name without "& cutter" and the generic words. */
export function shortName(a: Accessory): string {
  return substringBefore(a.name, '&').split(' Clipper Blade').join('').split(' Trimmer Blade').join('').split(' Blade').join('').trim()
}

// ---------------------------------------------------------------- MotorArt.kt data

export type MotorStyle = 'BLDC' | 'CLASSIC' | 'ROTOR'

export interface DryerMotor {
  key: string
  label: string
  blades: number
  style: MotorStyle
}

/** MotorArtKt.DRYER_MOTORS (the tiles of the "DRYER MOTOR" selector). */
export const DRYER_MOTORS: DryerMotor[] = [
  { key: 'bldc29', label: 'BLDC 29 mm', blades: 13, style: 'BLDC' },
  { key: 'bldc32', label: 'BLDC 32 mm', blades: 15, style: 'BLDC' },
  { key: 'acdc7', label: 'AC / DC', blades: 7, style: 'CLASSIC' },
  { key: 'acdc9', label: 'AC / DC', blades: 9, style: 'CLASSIC' },
]

/** UnifiedDashboard: the style of the selected dryer motor key; BLDC when the key is "other" / unknown. */
export const motorStyleForKey = (key: string): MotorStyle => DRYER_MOTORS.find(m => m.key === key)?.style ?? 'BLDC'

/** The blade-count range the selector accepts (IntRange(2, 40), also the coerceIn in drawMotor). */
export const MIN_BLADES = 2
export const MAX_BLADES = 40

/**
 * Blade count from a known motor speed: the fan tone heard (Hz) times 60 divided by the typed RPM.
 * Only the digits of [rpmText] count; null when there is no usable speed or no tone.
 */
export function bladeCountFromRpm(rpmText: string, toneHz: number): number | null {
  const digits = rpmText.replace(/[^0-9]/g, '')
  const rpm = digits ? parseInt(digits, 10) : NaN
  if (!Number.isFinite(rpm) || !(rpm > 0) || !(toneHz > 0)) return null
  return Math.round((60 * toneHz) / rpm)
}

/** True when [blades] is something the selector may apply (2..40). */
export const isValidBladeCount = (blades: number | null): blades is number => blades != null && blades >= MIN_BLADES && blades <= MAX_BLADES

/** The dryer motor tile whose blade count equals [blades], or "other" (the CONFIRM button of the finder dialog). */
export const keyForBladeCount = (blades: number): string => DRYER_MOTORS.find(m => m.blades === blades)?.key ?? 'other'

/**
 * SpinningMotor spin speed in degrees per second: 0 when stopped, 40 when running without a reading,
 * otherwise displayedValue / 60 limited to 60..1100 (exactly as MotorArt.kt writes it).
 */
export function spinDegPerSec(running: boolean, displayedValue: number): number {
  if (!running) return 0
  return displayedValue <= 0 ? 40 : coerceIn(displayedValue / 60, 60, 1100)
}

// ---------------------------------------------------------------- drawMotor geometry

/**
 * Geometry of MotorArt.kt drawMotor() in a unit where the drawing radius `min` (= half the smaller canvas side * 0.96)
 * is [R] and the centre is (0, 0). Angles clockwise from 3 o'clock, y down (same as Compose / SVG).
 */
export interface MotorStroke { r: number; width: number; alpha: number }
export interface MotorPlan {
  /** Circles drawn as outlines (before the rotating part). */
  rings: MotorStroke[]
  /** Static arcs drawn as outlines: path data + stroke width + alpha multiplier. */
  arcs: { d: string; width: number; alpha: number }[]
  /** Filled shapes that rotate (blade polygons): path data, alpha multiplier 1. */
  blades: string[]
  /** Stroked shapes that rotate: lines/arcs with width (alpha 1). */
  spokes: { d: string; width: number }[]
  /** Filled circles drawn on top, not affected by rotation: radius + alpha multiplier (colored) . */
  discs: { r: number; alpha: number }[]
  /** The dark hub dot (black @ 0.6) radius. */
  hub: number
  /** Outline ring drawn after the blades (CLASSIC). */
  topRing: MotorStroke | null
}

const f = (n: number) => Math.round(n * 1000) / 1000
const pt = (r: number, deg: number) => { const a = (deg * Math.PI) / 180; return `${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}` }
/** Stroked arc as SVG path data, centre (0,0), start angle and sweep in degrees (sweep < 180). */
const arcPath = (r: number, start: number, sweep: number) => `M ${pt(r, start)} A ${f(r)} ${f(r)} 0 ${sweep > 180 ? 1 : 0} 1 ${pt(r, start + sweep)}`

export function motorPlan(style: MotorStyle, bladeCount: number, R = 48): MotorPlan {
  const n = coerceIn(Math.trunc(bladeCount), MIN_BLADES, MAX_BLADES)
  const plan: MotorPlan = { rings: [], arcs: [], blades: [], spokes: [], discs: [], hub: 0, topRing: null }
  if (style === 'BLDC') {
    plan.rings.push({ r: R, width: R * 0.05, alpha: 1 }, { r: R * 0.9, width: R * 0.02, alpha: 0.5 })
    const inner = R * 0.26, outer = R * 0.86
    const sweepFront = (360 / n) * 0.55, sweepTip = (360 / n) * 0.22
    for (let k = 0; k < n; k++) {
      const base = (k * 360) / n
      let d = ''
      for (let i = 0; i <= 10; i++) {
        const t = i / 10
        d += `${i === 0 ? 'M' : 'L'} ${pt(inner + (outer - inner) * t, base + 38 * t)} `
      }
      for (let i = 10; i >= 0; i--) {
        const t = i / 10
        d += `L ${pt(inner + (outer - inner) * t, base + 38 * t - (sweepFront + (sweepTip - sweepFront) * t))} `
      }
      plan.blades.push(d + 'Z')
    }
    plan.discs.push({ r: R * 0.27, alpha: 1 })
    plan.hub = R * 0.08
  } else if (style === 'CLASSIC') {
    for (let k = 0; k < n; k++) {
      const a = (k * 360) / n
      const half = ((Math.PI / n) * 0.42 * 180) / Math.PI // d in degrees
      const rin = R * 0.34, rout = R * 0.92
      plan.blades.push(`M ${pt(rin, a - half * 0.6)} L ${pt(rout, a - half)} L ${pt(rout, a + half)} L ${pt(rin, a + half * 0.6)} Z`)
    }
    plan.topRing = { r: R * 0.36, width: R * 0.05, alpha: 1 }
    plan.discs.push({ r: R * 0.3, alpha: 0.6 })
    plan.hub = R * 0.07
  } else {
    plan.rings.push({ r: R, width: R * 0.06, alpha: 1 })
    plan.arcs.push({ d: arcPath(R * 0.85, 30, 120), width: R * 0.12, alpha: 0.5 }, { d: arcPath(R * 0.85, 210, 120), width: R * 0.12, alpha: 0.5 })
    for (let i = 0; i < 3; i++) {
      plan.spokes.push({ d: `M 0 0 L ${pt(R * 0.62, i * 120)}`, width: R * 0.14 })
      plan.spokes.push({ d: arcPath(R * 0.68, i * 120 - 35, 70), width: R * 0.12 })
    }
    plan.discs.push({ r: R * 0.16, alpha: 1 })
  }
  return plan
}
