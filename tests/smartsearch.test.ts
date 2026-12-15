import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCatalog } from '../src/data/product'
import { parseAccessories } from '../src/data/accessory'
import { SmartSearch, parseSmartQuery, searchAccessories, searchProducts } from '../src/data/smartsearch'

const products = parseCatalog(readFileSync('public/data/products.json', 'utf8'))
const accessories = parseAccessories(readFileSync('public/data/accessories.json', 'utf8'))
const brands = [...new Set([...products.map(p => p.brand), ...accessories.map(a => a.brand)])]

describe('SmartSearch.parse', () => {
  it('understands "cordless clipper under $200"', () => {
    const q = parseSmartQuery('cordless clipper under $200', brands)
    expect(q.maxPrice).toBe(200)
    expect(q.cordless).toBe(true)
    expect([...q.categories]).toEqual(['CLIPPER'])
    expect(q.understood).toEqual(['≤ $200', 'Cordless', 'Clippers'])
    expect(q.words).toEqual([])
  })
  it('reads min price, USB-C and corded', () => {
    const q = parseSmartQuery('usb-c trimmer over 50 corded', brands)
    expect(q.minPrice).toBe(50)
    expect(q.usbC).toBe(true)
    expect(q.cordless).toBe(false)
    expect([...q.categories]).toEqual(['TRIMMER'])
  })
  it('joins two-word product names and drops fillers', () => {
    const q = parseSmartQuery('show me a flat iron', ['Gamma+'])
    expect([...q.categories]).toEqual(['STRAIGHTENER'])
    expect(q.words).toEqual([])
  })
  it('matches brand names with + and "plus"', () => {
    expect([...parseSmartQuery('gamma plus clipper', ['Gamma+']).brands]).toEqual(['Gamma+'])
    expect([...parseSmartQuery('babyliss trimmer', ['BaBylissPRO']).brands]).toEqual(['BaBylissPRO'])
  })
  it('keeps the Kotlin object shape', () => {
    expect(SmartSearch.parse).toBe(parseSmartQuery)
  })
})

describe('SmartSearch results', () => {
  it('only returns cordless clippers within the price', () => {
    const q = parseSmartQuery('cordless clipper under $200', brands)
    const list = searchProducts(q, products)
    expect(list.length).toBeGreaterThan(0)
    for (const p of list) {
      expect(p.category).toBe('CLIPPER')
      expect(p.priceUsd).not.toBeNull()
      expect(p.priceUsd!).toBeLessThanOrEqual(200)
    }
    expect(searchAccessories(q, accessories)).toEqual([])
  })
  it('an accessory word hides products and a product word hides accessories', () => {
    expect(searchProducts(parseSmartQuery('blade', brands), products)).toEqual([])
    expect(searchAccessories(parseSmartQuery('clipper', brands), accessories)).toEqual([])
    expect(searchAccessories(parseSmartQuery('blade', brands), accessories).every(a => a.type === 'BLADE')).toBe(true)
  })
  it('puts Stylecraft first', () => {
    const list = searchProducts(parseSmartQuery('clipper', brands), products)
    const firstOther = list.findIndex(p => p.brand.toLowerCase() !== 'stylecraft')
    expect(list.slice(0, firstOther).every(p => p.brand.toLowerCase() === 'stylecraft')).toBe(true)
  })
})
