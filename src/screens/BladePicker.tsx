// Port of BladePicker.kt (BladePicker, BladeBars, ScoreBar). Not a screen of its own: it is a section at the top of the
// Accessories grid (a full-width grid item, shown only for the BLADE accessories) and BladeBars also sits in the blade's detail card.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Accessory } from '../data/accessory'
import { BLADE_GOLD, BLADE_NOTE, BladeProfile, bladeProfile, cutterOrMaterial, shortName } from '../data/blades'
import { t } from '../ui/i18n'
import { AccessoryImage } from './AccessoriesScreen'
import './bladepicker.css'

const CARD_W = 128
const GAP = 10
const STRIDE = CARD_W + GAP

/** Bulk / Fade / Detail bars of a profile (BladeBars). */
export function BladeBars({ profile }: { profile: BladeProfile }) {
  return (
    <>
      <ScoreBar label={t('Bulk')} value={profile.bulk} />
      <ScoreBar label={t('Fade')} value={profile.fade} />
      <ScoreBar label={t('Detail')} value={profile.detail} />
    </>
  )
}

function ScoreBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="bp-score">
      <span className="bp-score-label">{label}</span>
      <div className="bp-score-track"><div className="bp-score-fill" style={{ width: `${value * 100}%` }} /></div>
    </div>
  )
}

const ChevronLeft = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="#CCCCCC" aria-hidden="true"><path d="M15.41 16.59L10.83 12l4.58-4.59L14 6l-6 6 6 6 1.41-1.41z" /></svg>
const ChevronRight = () => <svg width="24" height="24" viewBox="0 0 24 24" fill="#CCCCCC" aria-hidden="true"><path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z" /></svg>

export interface BladePickerProps {
  /** The BLADE accessories (AccessoryType.BLADE). */
  blades: Accessory[]
  /** Tap the selected blade again, or DETAILS: open the accessory. */
  onOpen: (a: Accessory) => void
  className?: string
}

/** Swipeable row of blade cards with a position bar, Previous / Next arrows and the selected blade's bars. */
export function BladePicker({ blades, onOpen, className }: BladePickerProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [first, setFirst] = useState(0)
  const [visible, setVisible] = useState(1)

  const selected = blades.find(b => b.id === selectedId) ?? blades[0]
  const profile = useMemo(() => (selected ? bladeProfile(selected) : null), [selected])
  const profiles = useMemo(() => new Map(blades.map(b => [b.id, bladeProfile(b)])), [blades])

  // firstVisibleItemIndex / visibleItemsInfo.size of the LazyRow, from the scroll position.
  const measure = useCallback(() => {
    const el = listRef.current
    if (!el) return
    const left = el.scrollLeft, right = left + el.clientWidth
    let f = 0
    while (f < blades.length - 1 && f * STRIDE + CARD_W <= left) f++
    let l = f
    while (l < blades.length - 1 && (l + 1) * STRIDE < right) l++
    setFirst(f)
    setVisible(Math.max(l - f + 1, 1))
  }, [blades.length])
  useLayoutEffect(measure, [measure])
  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  const scrollToItem = (index: number) => listRef.current?.scrollTo({ left: index * STRIDE, behavior: 'smooth' })

  if (blades.length === 0 || !selected || !profile) return null
  const size = blades.length
  const thumbW = size > visible ? visible / size : 1
  const thumbPos = size > visible ? Math.min(Math.max(first / Math.max(size - visible, 1), 0), 1) : 0

  return (
    <div className={'bp' + (className ? ' ' + className : '')}>
      <div className="bp-title">{t('BLADE PICKER')}</div>
      <div className="bp-sub">{t('Swipe and tap a blade to see what it does best')}</div>
      <div className="bp-list" ref={listRef} onScroll={measure}>
        {blades.map(b => {
          const p = profiles.get(b.id)!
          const on = b.id === selected.id
          return (
            <button key={b.id} type="button" className={'bp-card' + (on ? ' on' : '')} onClick={() => (on ? onOpen(b) : setSelectedId(b.id))}>
              <div className="bp-photo"><AccessoryImage item={b} /></div>
              <div className="bp-tag" style={{ color: p.tagColor }}>{p.tag}</div>
              <div className="bp-name">{shortName(b)}</div>
              <div className="bp-cutter">{cutterOrMaterial(b)}</div>
            </button>
          )
        })}
      </div>
      <div className="bp-nav">
        <button type="button" className="bp-arrow" aria-label={t('Previous')} onClick={() => scrollToItem(Math.max(first - 1, 0))}><ChevronLeft /></button>
        <div className="bp-track">
          <div className="bp-thumb" style={{ width: `${thumbW * 100}%`, left: `${thumbPos * (1 - thumbW) * 100}%` }} />
        </div>
        <button type="button" className="bp-arrow" aria-label={t('Next')} onClick={() => scrollToItem(Math.min(first + 1, size - 1))}><ChevronRight /></button>
      </div>
      <div className="bp-selname">{shortName(selected)}</div>
      <BladeBars profile={profile} />
      <div className="bp-foot">
        <div className="bp-note" style={{ color: BLADE_NOTE }}>{t("Bars are estimates from each blade's design (blade type, tooth and width) as the brand describes it, not lab tests.")}</div>
        <button type="button" className="bp-details" style={{ color: BLADE_GOLD }} onClick={() => onOpen(selected)}>{t('DETAILS')}</button>
      </div>
    </div>
  )
}
