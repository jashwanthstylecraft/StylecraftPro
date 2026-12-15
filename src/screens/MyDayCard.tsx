import { useMemo, useState } from 'react'
import './myday.css'
import { useLeads } from '../data/leads'
import { usePref } from '../data/prefs'
import { Brand } from '../ui/Common'
import { staggerStyle } from '../ui/Motion'
import { Icon } from '../ui/icons'
import { t, useLang } from '../ui/i18n'
import { dayStats, greetingFor, firstWord } from './dayStats'

const PATH_EVENT = 'M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z'
const OVERDUE_RED = '#FF8A65'
const AMBER = '#FFD740'
const GREEN = '#69F0AE'

const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

/** "EEE MMM d, h:mm a" */
function fmtFollowUp(ms: number): string {
  const d = new Date(ms)
  return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${d.toLocaleDateString(undefined, { month: 'short' })} ${d.getDate()}, ` +
    d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** HomeDashboard.kt MyDayCard: greeting, four counters and the next follow-up; tapping the next-follow-up row opens Leads. */
export function MyDayCard({ onOpenLeads }: { onOpenLeads: () => void }) {
  useLang()
  const leads = useLeads()
  const rep = usePref('repName')
  const stats = useMemo(() => dayStats(leads), [leads])
  const [hour] = useState(() => new Date().getHours())
  const greet = t(greetingFor(hour))
  const first = firstWord(rep)
  const next = stats.next
  const late = next != null && next.followUpAt! < Date.now()
  const shop = next?.shop && next.shop.trim() ? ` · ${next.shop}` : ''

  return (
    <div className="stagger" style={staggerStyle(1, 70, 10)}>
      <div className="myday">
        <div className="myday-label">{t('MY DAY')}</div>
        <div className="myday-greet">{first ? `${greet}, ${first}` : greet}</div>
        <div className="myday-tiles">
          <StatTile value={String(stats.thisWeek)} label={t('LEADS THIS WEEK')} color={Brand.Cyan} />
          <StatTile value={String(stats.due + stats.overdue)}
            label={stats.overdue <= 0 ? t('FOLLOW-UPS TODAY') : `${t('DUE')} · ${stats.overdue} ${t('LATE')}`}
            color={stats.overdue <= 0 ? OVERDUE_RED : AMBER} />
          <StatTile value={String(stats.hot)} label={t('WANT A DEMO')} color={GREEN} />
          <StatTile value={String(stats.won)} label={t('WON')} color={Brand.Lime} />
        </div>
        <button className="myday-next bounce" onClick={onOpenLeads}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ fill: Brand.Cyan, flex: '0 0 auto' }}><path d={PATH_EVENT} /></svg>
          <div className="txt">
            {next == null ? (
              <>
                <div className="l1">{t('No follow-ups planned')}</div>
                <div className="l2">{t('Set a follow-up date on each lead so nobody goes cold')}</div>
              </>
            ) : (
              <>
                <div className="l1 ellipsis">{t('Next') + ': ' + next.name + shop}</div>
                <div className="l2" style={{ color: late ? OVERDUE_RED : undefined }}>{(late ? t('Overdue since') + ' ' : '') + fmtFollowUp(next.followUpAt!)}</div>
              </>
            )}
          </div>
          <Icon name="chevronRight" className="chev" />
        </button>
      </div>
    </div>
  )
}

function StatTile({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <div className="myday-stat" style={{ background: hexA(color, 0.1) }}>
      <div className="v" style={{ color }}>{value}</div>
      <div className="k">{label}</div>
    </div>
  )
}
