import { describe, it, expect } from 'vitest'
import { newLead, LeadStatus } from '../src/data/leads'
import { dayStats, greetingFor, firstWord } from '../src/screens/dayStats'
import { parseWorldDots, placeOnMap, introProgress, WORLD_ROWS } from '../src/ui/worldmap'

// Wednesday 2026-12-16 15:30 local
const NOW = new Date(2026, 11, 16, 15, 30).getTime()
const at = (d: number, h = 9) => new Date(2026, 11, d, h).getTime()
const lead = (o: Parameters<typeof newLead>[0]) => newLead(o)

describe('dayStats (HomeDashboard.kt)', () => {
  it('counts week (Sunday start), today, overdue, hot, won and picks the earliest follow-up', () => {
    const leads = [
      lead({ name: 'A', timestamp: at(13) }),                                        // Sunday: this week
      lead({ name: 'B', timestamp: at(12, 23) }),                                    // Saturday: last week
      lead({ name: 'C', timestamp: at(14), followUpAt: at(16, 8) }),                 // due today
      lead({ name: 'D', timestamp: at(1), followUpAt: at(15, 23), wantsVisit: true }), // overdue (yesterday), hot
      lead({ name: 'E', timestamp: at(1), followUpAt: at(17, 0) }),                  // tomorrow: not due
      lead({ name: 'F', timestamp: at(1), followUpAt: at(10), status: LeadStatus.WON }), // won: excluded from follow-ups
      lead({ name: 'G', timestamp: at(1), followUpAt: at(9), status: LeadStatus.LOST, wantsVisit: true }),
      lead({ name: 'H', timestamp: at(1), wantsVisit: true }),                        // hot, no date
    ]
    const s = dayStats(leads, NOW, 0)
    expect(s.thisWeek).toBe(2 + 0) // A and C
    expect(s.due).toBe(1)
    expect(s.overdue).toBe(1)
    expect(s.hot).toBe(2) // D and H (G is lost)
    expect(s.won).toBe(1)
    expect(s.next?.name).toBe('D')
  })

  it('week start follows the first day of the week (Monday)', () => {
    const sunday = lead({ name: 'S', timestamp: at(13) })
    expect(dayStats([sunday], NOW, 0).thisWeek).toBe(1)
    expect(dayStats([sunday], NOW, 1).thisWeek).toBe(0)
  })

  it('today is [midnight, midnight + 24h)', () => {
    const midnight = new Date(2026, 11, 16).getTime()
    const edge = [lead({ name: 'a', followUpAt: midnight }), lead({ name: 'b', followUpAt: midnight - 1 }), lead({ name: 'c', followUpAt: midnight + 86400000 })]
    const s = dayStats(edge, NOW, 0)
    expect(s.due).toBe(1)
    expect(s.overdue).toBe(1)
  })

  it('has no next lead when nothing is planned', () => {
    expect(dayStats([lead({ name: 'x' })], NOW, 0).next).toBeNull()
    expect(dayStats([], NOW, 0)).toMatchObject({ thisWeek: 0, due: 0, overdue: 0, hot: 0, won: 0, next: null })
  })
})

describe('greeting', () => {
  it('uses 5-11 morning, 12-17 afternoon, else evening', () => {
    expect([4, 5, 11, 12, 17, 18, 23].map(greetingFor)).toEqual(
      ['Good evening', 'Good morning', 'Good morning', 'Good afternoon', 'Good afternoon', 'Good evening', 'Good evening'])
  })
  it('takes the first word of the rep name', () => {
    expect(firstWord('  Ana  Lopez ')).toBe('Ana')
    expect(firstWord('   ')).toBe('')
  })
})

describe('world map', () => {
  it('parses # as land with column / row', () => {
    expect(parseWorldDots('.#\n#.#')).toEqual([[1, 0], [0, 1], [2, 1]])
  })
  it('places lat/lon like WorldDots.place', () => {
    const [x, y] = placeOnMap(0, 0)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo((40 + 0.5) / WORLD_ROWS)
  })
  it('intro timeline: logo starts at 1100ms, tag at 1700ms', () => {
    expect(introProgress(1000).logo).toBe(0)
    expect(introProgress(1800).logo).toBe(1)
    expect(introProgress(1699).tag).toBe(0)
    expect(introProgress(2300).tag).toBe(1)
    expect(introProgress(450).mapIn).toBeCloseTo(0.5)
  })
})
