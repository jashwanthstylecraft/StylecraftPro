import { Lead, LeadStatus } from '../data/leads'

/** HomeDashboard.kt DayStats. */
export interface DayStats {
  /** Leads captured since the start of this week (all statuses). */
  thisWeek: number
  /** Open leads with a follow-up planned for today. */
  due: number
  /** Open leads whose follow-up date is before today. */
  overdue: number
  /** Open leads that asked for a visit / demo. */
  hot: number
  /** Leads with status Won. */
  won: number
  /** Open lead with the earliest follow-up date. */
  next: Lead | null
}

const DAY_MS = 86400000

/** java.util.Calendar.getFirstDayOfWeek() for the browser locale, as a JS weekday (0 = Sunday); US default Sunday. */
export function localeFirstDayOfWeek(): number {
  try {
    const loc = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } }
    const info = loc.getWeekInfo ? loc.getWeekInfo() : loc.weekInfo
    if (info && info.firstDay >= 1 && info.firstDay <= 7) return info.firstDay % 7
  } catch { /* fall through */ }
  return 0
}

/** Counting rules of HomeDashboard.kt dayStats(leads, now). `firstDayOfWeek` is a JS weekday (0 = Sunday). */
export function dayStats(leads: Lead[], now: number = Date.now(), firstDayOfWeek: number = localeFirstDayOfWeek()): DayStats {
  const c = new Date(now)
  c.setHours(0, 0, 0, 0)
  const todayStart = c.getTime()
  const todayEnd = todayStart + DAY_MS
  // Calendar.set(DAY_OF_WEEK, firstDayOfWeek): the first day of the current week, at midnight
  c.setDate(c.getDate() - ((c.getDay() - firstDayOfWeek + 7) % 7))
  const weekStart = c.getTime()

  const open = leads.filter(l => !(l.status === LeadStatus.WON || l.status === LeadStatus.LOST))
  const withDate = open.filter(l => l.followUpAt != null)
  const thisWeek = leads.filter(l => l.timestamp >= weekStart).length
  const due = withDate.filter(l => l.followUpAt! >= todayStart && l.followUpAt! < todayEnd).length
  const overdue = withDate.filter(l => l.followUpAt! < todayStart).length
  const hot = open.filter(l => l.wantsVisit).length
  const won = leads.filter(l => l.status === LeadStatus.WON).length
  let next: Lead | null = null
  for (const l of withDate) if (next === null || l.followUpAt! < next.followUpAt!) next = l
  return { thisWeek, due, overdue, hot, won, next }
}

/** HomeDashboard.kt greeting by hour: 5-11 morning, 12-17 afternoon, otherwise evening. */
export function greetingFor(hour: number): 'Good morning' | 'Good afternoon' | 'Good evening' {
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** First word of the rep's name ("" when empty), as used in the greeting. */
export const firstWord = (name: string): string => name.trim().split(/\s+/)[0] ?? ''
