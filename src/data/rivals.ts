import { Product, isStylecraft } from './product'

/** Rivals.kt / BattleCards.kt (isHouseBrand): Stylecraft's own brand and its sister brand Gamma+. */
export const isHouseBrand = (p: Product): boolean => isStylecraft(p) || p.brand.toLowerCase() === 'gamma+'

/** Number of the six comparable numbers a product publishes (more published specs = a better-documented rival). */
function known(p: Product): number {
  return [p.runtimeMin, p.chargeMin, p.weightG, p.rpm, p.noiseDb, p.priceUsd].filter(v => v != null).length
}

/** Lower is better: price closeness (|ln(ours / theirs)|, or 1.0 when either price is missing), minus 0.06 per published spec. */
function score(ours: Product, p: Product): number {
  const a = ours.priceUsd, b = p.priceUsd
  const dist = a == null || b == null || a <= 0 || b <= 0 ? 1.0 : Math.abs(Math.log(a / b))
  return dist - known(p) * 0.06
}

export const Rivals = {
  /**
   * The rivals a buyer compares [ours] with: same category, not a house brand, closest price first
   * (spec-rich ones win ties). Picks one per brand first, then fills up to [max] with whatever is left.
   */
  pick(ours: Product, all: Product[], max = 3): Product[] {
    const candidates = all.filter(p => p.category === ours.category && !isHouseBrand(p) && p.id !== ours.id)
    if (candidates.length === 0) return []
    const sorted = [...candidates].sort((x, y) => score(ours, x) - score(ours, y))  // Array.sort is stable
    const picked: Product[] = []
    for (const p of sorted) {
      if (picked.length < max && !picked.some(q => q.brand.toLowerCase() === p.brand.toLowerCase())) picked.push(p)
    }
    for (const p of sorted) {
      if (picked.length < max && !picked.includes(p)) picked.push(p)
    }
    return picked
  },
}

/**
 * BattleCards.kt "If they bring up ..." line of the rep-prep box: [theirFirst] is the rival's first talking point,
 * [oursPoints] are our advantages (the first two are used). [tx] translates (t from ui/i18n).
 */
export function ifTheyBringUp(theirFirst: string, oursPoints: string[], tx: (s: string) => string): string {
  const take = oursPoints.slice(0, 2)
  const answer = take.length === 0
    ? tx('agree, then move to the feel in the hand and the blade: offer a demo.')
    : tx('agree, then move to') + ' ' + take.join('; ')
  return `${tx('If they bring up')} "${theirFirst}": ${answer}`
}
