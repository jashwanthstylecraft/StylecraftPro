import { useEffect, useMemo, useRef, useState } from 'react'
import './catalog.css'
import './search.css'
import { Product, categoryLabel, isStylecraft } from '../data/product'
import { Accessory, useAccessories } from '../data/accessory'
import { parseSmartQuery, searchAccessories, searchProducts } from '../data/smartsearch'
import { useProducts } from '../data/repository'
import { Brand, Field, Pill, ProductImage, ScreenHeader, Spinner } from '../ui/Common'
import { Icon } from '../ui/icons'
import { AccessoryCard } from './AccessoriesScreen'
import { staggerStyle } from '../ui/Motion'
import { t, useLang } from '../ui/i18n'

const AccessoryAccent = '#B388FF'

export { SmartSearch, parseSmartQuery, searchProducts, searchAccessories } from '../data/smartsearch'
export type { SmartQuery } from '../data/smartsearch'

// ---------------------------------------------------------------- screen

const EXAMPLES = ['cordless clipper under $200', 'usb-c trimmer', 'brushless', 'wahl blade', 'andis shaver', 'dryer under $100', 'magnetic guards']

/** One search box for every product and accessory. */
export function SearchScreen({ initial, onBack, onOpenProduct, onOpenAccessory }: {
  initial: string
  onBack: () => void
  onOpenProduct: (p: Product) => void
  onOpenAccessory: (a: Accessory) => void
}) {
  useLang()
  const products = useProducts()
  const accessories = useAccessories()
  const [query, setQuery] = useState(initial)
  const brands = useMemo(() => [...new Set([...products.map(p => p.brand), ...accessories.map(a => a.brand)])], [products, accessories])
  const parsed = useMemo(() => parseSmartQuery(query, brands), [query, brands])
  const pResults = useMemo(() => (query.trim() === '' ? [] : searchProducts(parsed, products)), [parsed, products, query])
  const aResults = useMemo(() => (query.trim() === '' ? [] : searchAccessories(parsed, accessories)), [parsed, accessories, query])
  const fieldRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (initial.trim() === '') fieldRef.current?.querySelector('input')?.focus() }, [initial])
  const blank = query.trim() === ''

  return (
    <div className="screen">
      <ScreenHeader title={t('SEARCH')} subtitle={blank ? t('PRODUCTS & ACCESSORIES') : `${pResults.length + aResults.length} ` + t('RESULTS')} onBack={onBack} />
      <div className="srch-field" ref={fieldRef}>
        <Field value={query} onChange={setQuery} placeholder={t('Try: cordless clipper under $200')} icon={<Icon name="search" />}
          trailing={query !== '' ? <button className="icon-btn" onClick={() => setQuery('')} aria-label="Clear"><Icon name="close" /></button> : undefined} />
      </div>

      {/* What the search understood */}
      {parsed.understood.length > 0 && (
        <div className="srch-chips">
          {parsed.understood.map(u => <Pill key={u} text={t(u)} color={Brand.Lime} />)}
        </div>
      )}

      {blank ? (
        <div className="scroll">
          <div className="srch-try">{t('TRY')}</div>
          {EXAMPLES.map((ex, i) => (
            <div key={ex} className="stagger" style={staggerStyle(i, 40)}>
              <button className="srch-example" onClick={() => setQuery(ex)}>{`⌕  ${ex}`}</button>
            </div>
          ))}
        </div>
      ) : pResults.length === 0 && aResults.length === 0 ? (
        <div className="srch-empty">{t('Nothing matches. Try fewer words.')}</div>
      ) : (
        <div className="scroll">
          <div className="srch-grid">
            {pResults.length > 0 && (
              <>
                <div className="srch-head" style={{ color: Brand.Cyan }}>{t('PRODUCTS') + ` (${pResults.length})`}</div>
                {pResults.map((p, i) => (
                  <div key={'p_' + p.id} className="stagger" style={staggerStyle(i % 10, 45)}>
                    <SearchProductCard p={p} onClick={() => onOpenProduct(p)} />
                  </div>
                ))}
              </>
            )}
            {aResults.length > 0 && (
              <>
                <div className="srch-head" style={{ color: AccessoryAccent, paddingTop: 8 }}>{t('ACCESSORIES') + ` (${aResults.length})`}</div>
                {aResults.map((a, i) => (
                  <div key={'a_' + a.id} className="stagger" style={staggerStyle(i % 10, 45)}>
                    <AccessoryCard item={a} onClick={() => onOpenAccessory(a)} />
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function SearchProductCard({ p, onClick }: { p: Product; onClick: () => void }) {
  const line = [p.motorType, p.chargingPort].filter(Boolean).join(' · ')
  return (
    <button className="srch-card bounce" onClick={onClick}>
      <div className="cat-photo">
        <div className="fit"><ProductImage product={p} /></div>
        {p.priceUsd != null && <div className="cat-price">${p.priceUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })}</div>}
      </div>
      <div className="cat-info">
        <div className="cat-brand" style={{ color: isStylecraft(p) ? Brand.Red : Brand.Cyan }}>{p.brand.toUpperCase() + ' · ' + t(categoryLabel(p.category)).toUpperCase()}</div>
        <div className="cat-name">{p.name}</div>
        {line !== '' && <div className="srch-line">{line}</div>}
      </div>
    </button>
  )
}

// Local copy of the accessory card (AccessoriesScreen.tsx belongs to another screen group).
