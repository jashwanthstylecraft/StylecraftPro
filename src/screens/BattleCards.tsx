import { useMemo, useState } from 'react'
import { Product, displayName, isStylecraft } from '../data/product'
import { talkingPoints } from '../data/talking'
import { Rivals, ifTheyBringUp, isHouseBrand } from '../data/rivals'
import { RepPrep, useRepPrep } from '../data/repprep'
import { money } from '../data/format'
import { Brand, ProductImage } from '../ui/Common'
import { staggerStyle } from '../ui/Motion'
import { t, useLang } from '../ui/i18n'
import { DIcon } from './detailIcons'
import './battlecards.css'

const REP_PREP_COLOR = '#FFAB40'

/**
 * BattleCards.kt: on a Stylecraft / Gamma+ product page, "why this wins" against the rivals buyers compare it with
 * (closest price first). With Rep Prep on (Settings), also shows the rival's own talking points and how to answer them.
 */
export function BattleCard({ ours, all, onCompare }: { ours: Product; all: Product[]; onCompare: (rival: Product) => void }) {
  const lang = useLang()
  const spanish = lang === 'es'
  const repPrep = useRepPrep()
  const rivals = useMemo(() => Rivals.pick(ours, all), [ours.id, all])  // eslint-disable-line react-hooks/exhaustive-deps
  // remember(ours.id): the picked rival resets when another product opens (the screen is keyed by product id too)
  const [selected, setSelected] = useState(0)

  const rival = rivals.length === 0 ? null : rivals[Math.min(Math.max(selected, 0), rivals.length - 1)]
  const oursWin = useMemo(() => rival ? talkingPoints(ours, rival, spanish) : [], [ours.id, rival?.id, spanish])  // eslint-disable-line react-hooks/exhaustive-deps
  const theirs = useMemo(() => rival ? talkingPoints(rival, ours, spanish) : [], [ours.id, rival?.id, spanish])  // eslint-disable-line react-hooks/exhaustive-deps

  if (!isHouseBrand(ours) || rival == null) return null

  const who = isStylecraft(ours) ? 'STYLECRAFT' : ours.brand.toUpperCase()
  const sub = [rival.model, rival.priceUsd != null ? money(rival.priceUsd) : null].filter(x => x != null).join('  ·  ')

  return (
    <div className="stagger" style={{ ...staggerStyle(4), padding: '20px 16px 0' }}>
      <div className="card bc-card">
        <div className="bc-why">{t('WHY') + ' ' + who}</div>
        <div className="bc-muted11">{t('Compared with')}</div>
        <div className="bc-chips">
          {rivals.map((r, i) => (
            <button key={r.id} className={'bc-chip' + (i === Math.min(Math.max(selected, 0), rivals.length - 1) ? ' on' : '')}
              onClick={() => setSelected(i)}>{r.brand.toUpperCase()}</button>
          ))}
        </div>

        <div className="bc-rival">
          <div className="bc-photo"><ProductImage product={rival} /></div>
          <div className="bc-rival-text">
            <div className="bc-rival-name clamp-2">{displayName(rival)}</div>
            <div className="bc-muted12">{sub}</div>
          </div>
        </div>

        {oursWin.length > 0
          ? <PointsList title={t('OUR ADVANTAGES')} items={oursWin.slice(0, 5)} color={Brand.Lime} empty="" top={12} />
          : <PointsList title={t('WHAT SETS IT APART')} items={ours.features.slice(0, 4)} color={Brand.Lime} empty="" top={12} />}

        {repPrep && (
          <div className="bc-prep">
            <div className="bc-prep-head">
              <div className="bc-prep-title">{t('REP PREP · NOT FOR CUSTOMERS')}</div>
              <button className="bc-hide" onClick={() => RepPrep.lock()}>{t('HIDE')}</button>
            </div>
            <PointsList title={t('THEIR TALKING POINTS')} items={theirs.slice(0, 4)} color={REP_PREP_COLOR}
              empty={t('None: every published spec is equal or better on ours.')} top={6} />
            {theirs.length > 0 && <div className="bc-reply">{ifTheyBringUp(theirs[0], oursWin, t)}</div>}
          </div>
        )}

        <button className="btn btn-outline btn-block bc-full" onClick={() => onCompare(rival)}>
          <DIcon name="compareArrows" color={Brand.Cyan} />
          <span style={{ width: 8, flex: '0 0 auto' }} />
          <span style={{ color: Brand.Cyan, fontWeight: 700 }}>{t('FULL SIDE-BY-SIDE')}</span>
        </button>
      </div>
    </div>
  )
}

/** PointsList: a letter-spaced title, then bullets (or the muted [empty] text when there is nothing to list). */
function PointsList({ title, items, color, empty, top }: { title: string; items: string[]; color: string; empty: string; top: number }) {
  return (
    <div style={{ marginTop: top }}>
      <div className="bc-points-title" style={{ color }}>{title}</div>
      {items.length > 0
        ? items.map((line, i) => (
          <div key={i} className="row bc-point">
            <span style={{ color, fontWeight: 900 }}>•</span>
            <span style={{ width: 6, flex: '0 0 auto' }} />
            <span style={{ color: '#fff', fontSize: 13 }}>{line}</span>
          </div>
        ))
        : <div className="bc-muted12" style={{ paddingTop: 4 }}>{empty}</div>}
    </div>
  )
}
