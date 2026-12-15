import { describe, expect, it } from 'vitest'
import type { Product } from '../src/data/product'
import { Rivals, ifTheyBringUp, isHouseBrand } from '../src/data/rivals'
import { RepPrep } from '../src/data/repprep'
import { talkingPoints } from '../src/data/talking'

const mk = (o: Partial<Product>): Product => ({
  id: 'x', brand: 'Acme', name: 'X', category: 'CLIPPER', model: null, runtimeMin: null, chargeMin: null, weightG: null, rpm: null,
  noiseDb: null, priceUsd: null, features: [], ...o,
} as unknown as Product)

describe('Rivals.pick', () => {
  const ours = mk({ id: 's1', brand: 'Stylecraft', priceUsd: 100 })
  it('skips house brands, other categories and itself', () => {
    const all = [ours, mk({ id: 'g', brand: 'Gamma+', priceUsd: 100 }), mk({ id: 'd', brand: 'Wahl', category: 'DRYER' as never, priceUsd: 100 }), mk({ id: 'w', brand: 'Wahl', priceUsd: 100 })]
    expect(Rivals.pick(ours, all).map(p => p.id)).toEqual(['w'])
    expect(isHouseBrand(mk({ brand: 'gamma+' }))).toBe(true)
  })
  it('orders by price closeness, one per brand first, then fills', () => {
    const all = [
      mk({ id: 'a1', brand: 'A', priceUsd: 101 }), mk({ id: 'a2', brand: 'A', priceUsd: 102 }),
      mk({ id: 'b1', brand: 'B', priceUsd: 150 }), mk({ id: 'c1', brand: 'C', priceUsd: 60 }),
    ]
    expect(Rivals.pick(ours, all).map(p => p.id)).toEqual(['a1', 'b1', 'c1'])   // a2 is a duplicate brand
    expect(Rivals.pick(ours, all, 4).map(p => p.id)).toEqual(['a1', 'b1', 'c1', 'a2'])
  })
  it('missing price scores 1.0 and every published spec takes 0.06 off', () => {
    const noPrice = mk({ id: 'n', brand: 'N' })
    const rich = mk({ id: 'r', brand: 'R', runtimeMin: 1, chargeMin: 1, weightG: 1, rpm: 1, noiseDb: 1 })          // 1.0 - 5 x 0.06
    const near = mk({ id: 'p', brand: 'P', priceUsd: 100 * Math.exp(0.6) })                                          // 0.6 - 0.06 = 0.54 (rich = 1.0 - 0.30 = 0.70)
    expect(Rivals.pick(ours, [noPrice, near, rich]).map(p => p.id)).toEqual(['p', 'r', 'n'])
  })
  it('returns nothing without candidates', () => { expect(Rivals.pick(ours, [ours])).toEqual([]) })
})

describe('talking points + rep prep text', () => {
  it('lists only specs where ours is better', () => {
    const o = mk({ brand: 'Stylecraft', noiseDb: 60, weightG: 300 }), t = mk({ noiseDb: 70, weightG: 250 })
    expect(talkingPoints(o, t)).toEqual(['Quieter: 60 dB vs 70 dB'])
    expect(talkingPoints(t, o)).toEqual(['Lighter in the hand: 250 g vs 300 g'])
  })
  it('builds the "If they bring up" line', () => {
    const id = (s: string) => s
    expect(ifTheyBringUp('Lighter', ['A', 'B', 'C'], id)).toBe('If they bring up "Lighter": agree, then move to A; B')
    expect(ifTheyBringUp('Lighter', [], id)).toBe('If they bring up "Lighter": agree, then move to the feel in the hand and the blade: offer a demo.')
  })
})

describe('RepPrep', () => {
  it('is off by default, unlocks only with the PIN (trimmed) and locks again', () => {
    expect(RepPrep.on.get()).toBe(false)
    expect(RepPrep.unlock('0000')).toBe(false)
    expect(RepPrep.unlock(' 1234 ')).toBe(true)
    expect(RepPrep.on.get()).toBe(true)
    expect(RepPrep.unlock('0000')).toBe(true)   // a wrong PIN never turns it off (same as Android)
    RepPrep.lock()
    expect(RepPrep.on.get()).toBe(false)
  })
})
