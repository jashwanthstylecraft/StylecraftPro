// Port of SmartSearch.kt (the v3.8 object that v3.2 kept inline in SearchScreen.kt). No React in here.
import { Category, Product, categoryPlural, isIron, isStylecraft } from './product'
import { Accessory, AccessoryType, accessoryIsOwnBrand, accessoryIsStylecraft, accessoryTypePlural } from './accessory'

/**
 * Understands everyday searches across products and accessories, e.g.
 * "cordless clipper under $150", "usb-c trimmer", "wahl blade", "brushless", "andis shaver".
 */
export interface SmartQuery {
  categories: Set<Category>
  accessoryTypes: Set<AccessoryType>
  brands: Set<string>
  maxPrice: number | null
  minPrice: number | null
  cordless: boolean | null
  usbC: boolean
  motorWords: string[]
  words: string[]
  /** Human-readable list of what was understood, shown as chips. */
  understood: string[]
}

const onlyAccessories = (q: SmartQuery) => q.accessoryTypes.size > 0 && q.categories.size === 0
const onlyProducts = (q: SmartQuery) => q.categories.size > 0 && q.accessoryTypes.size === 0

const CATEGORY_WORDS: [Category, string[]][] = [
  ['CLIPPER', ['clipper', 'clippers', 'maquina', 'máquina', 'maquinas', 'máquinas', 'cortadora']],
  ['TRIMMER', ['trimmer', 'trimmers', 'trimer', 'patillera', 'perfiladora', 'liner', 'outliner']],
  ['SHAVER', ['shaver', 'shavers', 'foil', 'afeitadora', 'rasuradora']],
  ['DRYER', ['dryer', 'dryers', 'secador', 'secadora', 'blowdryer']],
  ['STRAIGHTENER', ['straightener', 'straighteners', 'flatiron', 'flatirons', 'plancha', 'planchas', 'alisadora', 'alisadoras']],
  ['CURLING_IRON', ['curling', 'curler', 'curlers', 'wand', 'wands', 'marcel', 'rizador', 'rizadores', 'rizadora', 'tenaza', 'tenazas']],
]
const ACCESSORY_WORDS: [AccessoryType, string[]][] = [
  ['BLADE', ['blade', 'blades', 'cuchilla', 'cuchillas', 'cutter', 'cutters', 'foils', 'head']],
  ['GUARD', ['guard', 'guards', 'comb', 'combs', 'guía', 'guia', 'guias', 'guías', 'peine', 'peines']],
  ['CAPE', ['cape', 'capes', 'capa', 'capas']],
  ['OTHER', ['charger', 'base', 'dock', 'oil', 'aceite', 'spray', 'case', 'estuche']],
]
const MOTOR_VOCABULARY = ['brushless', 'magnetic', 'rotary', 'vector', 'in2', 'pivot', 'dc', 'torque', 'c4rbn', 'carbon', 'digital']
const FILLERS = new Set(['a', 'the', 'for', 'with', 'and', 'de', 'con', 'para', 'y', 'el', 'la', 'los', 'las', 'una', 'un', 'me', 'show', 'find', 'busca', 'muestra'])

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Literal replace of every occurrence (Kotlin String.replace). */
const replaceAllLiteral = (text: string, find: string, by: string) => text.split(find).join(by)

export function parseSmartQuery(raw: string, brandsKnown: Iterable<string>): SmartQuery {
  let text = raw.toLowerCase().trim()
  const understood: string[] = []
  let maxPrice: number | null = null
  let minPrice: number | null = null

  const maxM = /(?:under|below|less than|max|menos de|<)\s*\$?\s*(\d+(?:\.\d+)?)/.exec(text)
  if (maxM) { maxPrice = parseFloat(maxM[1]); understood.push(`≤ $${maxM[1]}`); text = replaceAllLiteral(text, maxM[0], ' ') }
  const minM = /(?:over|above|more than|min|más de|mas de|>)\s*\$?\s*(\d+(?:\.\d+)?)/.exec(text)
  if (minM) { minPrice = parseFloat(minM[1]); understood.push(`≥ $${minM[1]}`); text = replaceAllLiteral(text, minM[0], ' ') }

  let usbC = false
  const usbM = /usb[ -]?c|type[ -]?c|tipo[ -]?c/.exec(text)
  if (usbM) { usbC = true; understood.push('USB-C'); text = replaceAllLiteral(text, usbM[0], ' ') }

  let cordless: boolean | null = null
  if (/\bcordless\b|\binal[aá]mbric[ao]s?\b|\bbattery\b|\bbater[ií]a\b/.test(text)) { cordless = true; understood.push('Cordless') }
  else if (/\bcorded\b|\bcon cable\b/.test(text)) { cordless = false; understood.push('Corded') }
  text = text.replace(/\bcordless\b|\binal[aá]mbric[ao]s?\b|\bbattery\b|\bbater[ií]a\b|\bcorded\b|\bcon cable\b/g, ' ')

  const brands = new Set<string>()
  for (const b of brandsKnown) {
    const key = b.toLowerCase().trim().replace(/ professional$/, '')
    if (key === '') continue
    const variants = [...new Set([key, key.replace(/\+/g, ' plus'), key.replace(/\+/g, 'plus'), key.replace(/babylisspro/g, 'babyliss')])]
    // escape: brand names come from the online sheet and may contain . + ( ) etc.
    const pattern = (v: string) => new RegExp('(?<![\\p{L}\\p{N}])' + escapeRegex(v) + '(?![\\p{L}\\p{N}])', 'gu')
    const hit = variants.find(v => pattern(v).test(text))
    if (hit !== undefined) {
      brands.add(b); understood.push(b); text = text.replace(pattern(hit), ' ')
    }
  }

  // two-word product names become one token so "flat iron" and "curling iron" don't split up
  text = text.replace(/\bflat[ -]?irons?\b/g, ' flatiron ').replace(/\bcurling (irons?|wands?)\b/g, ' curling ').replace(/\bplanchas? de pelo\b/g, ' plancha ')
  const tokens = text.split(/[^\p{L}\p{N}.$-]+/u).filter(s => s.trim() !== '')
  const categories = new Set<Category>()
  const accTypes = new Set<AccessoryType>()
  const motor: string[] = []
  const words: string[] = []
  for (const tk of tokens) {
    const cat = CATEGORY_WORDS.find(([, ws]) => ws.includes(tk))?.[0]
    const acc = ACCESSORY_WORDS.find(([, ws]) => ws.includes(tk))?.[0]
    if (cat) { categories.add(cat); understood.push(categoryPlural(cat)) }
    else if (acc) { accTypes.add(acc); understood.push(accessoryTypePlural(acc)) }
    else if (MOTOR_VOCABULARY.includes(tk)) { motor.push(tk); understood.push(tk.charAt(0).toUpperCase() + tk.slice(1)) }
    else if (FILLERS.has(tk)) { /* ignore */ }
    else words.push(tk)
  }
  return { categories, accessoryTypes: accTypes, brands, maxPrice, minPrice, cordless, usbC, motorWords: motor, words, understood: [...new Set(understood)] }
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const has = (s: string | null | undefined, sub: string) => s != null && s.toLowerCase().includes(sub.toLowerCase())

function productText(p: Product): string {
  return [p.name, p.brand, p.model, p.motorType, p.chargingPort, p.guards, p.ions].filter((x): x is string => x != null)
    .concat(p.features).concat(p.upc).join(' ').toLowerCase()
}

export function searchProducts(q: SmartQuery, all: Product[]): Product[] {
  if (onlyAccessories(q)) return []
  return all.filter(p =>
    (q.categories.size === 0 || q.categories.has(p.category)) &&
    (q.brands.size === 0 || q.brands.has(p.brand)) &&
    (q.maxPrice == null || (p.priceUsd != null && p.priceUsd <= q.maxPrice)) &&
    (q.minPrice == null || (p.priceUsd != null && p.priceUsd >= q.minPrice)) &&
    (!q.usbC || has(p.chargingPort, 'usb-c') || has(p.chargingPort, 'usb c')) &&
    (q.cordless === true
      ? p.category !== 'DRYER' && (p.chargingPort != null
        ? p.chargingPort.toLowerCase() !== 'corded' && (!isIron(p.category) || p.chargingPort.toLowerCase().includes('cordless') || p.chargingPort.toLowerCase().includes('usb'))
        : !isIron(p.category))
      : q.cordless === false
        ? p.category === 'DRYER' || has(p.chargingPort, 'corded') || (isIron(p.category) && p.chargingPort == null)
        : true) &&
    q.motorWords.every(w => has(p.motorType, w) || p.features.some(f => has(f, w))) &&
    q.words.every(w => productText(p).includes(w)),
  ).sort((a, b) =>
    (Number(!isStylecraft(a)) - Number(!isStylecraft(b))) || (Number(a.brand !== 'Gamma+') - Number(b.brand !== 'Gamma+')) ||
    cmp(a.brand, b.brand) || cmp(a.name, b.name))
}

export function searchAccessories(q: SmartQuery, all: Accessory[]): Accessory[] {
  if (onlyProducts(q) || q.cordless != null || q.usbC || q.motorWords.length > 0) return []
  return all.filter(a =>
    (q.accessoryTypes.size === 0 || q.accessoryTypes.has(a.type)) &&
    (q.brands.size === 0 || q.brands.has(a.brand)) &&
    (q.maxPrice == null || (a.priceUsd != null && a.priceUsd <= q.maxPrice)) &&
    (q.minPrice == null || (a.priceUsd != null && a.priceUsd >= q.minPrice)) &&
    q.words.every(w => [a.name, a.brand, a.model, a.material, a.size, a.fitsText].filter((x): x is string => x != null).join(' ').toLowerCase().includes(w)),
  ).sort((a, b) =>
    (Number(!accessoryIsStylecraft(a)) - Number(!accessoryIsStylecraft(b))) || (Number(!accessoryIsOwnBrand(a)) - Number(!accessoryIsOwnBrand(b))) ||
    cmp(a.brand, b.brand) || cmp(a.name, b.name))
}

/** The Kotlin `object SmartSearch` (parse / products / accessories), for callers that want the same names. */
export const SmartSearch = { parse: parseSmartQuery, products: searchProducts, accessories: searchAccessories }
