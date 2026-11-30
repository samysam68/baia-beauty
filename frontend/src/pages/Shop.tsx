import { useEffect, useMemo, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Crumbs from '../components/Crumbs'
import Icon from '../components/Icon'
import ProductCard from '../components/ProductCard'
import { useLang, useMoney } from '../hooks/useMoney'
import { useDb } from '../db/store'
import { matchesWords, productHaystack } from '../db/search'
import { collapseGroups } from '../db/variants'
import { beacon } from '../api'
import { seoFor, useSeo } from '../seo'
import { sessionKey, trackSession } from '../track'
import './Shop.css'

type Sort = 'featured' | 'priceAsc' | 'priceDesc' | 'rating' | 'popular'

/** Listing produits : /shop, /c/:cat, /new, /search?q= (filtres + tri). */
export default function Shop({ mode }: { mode?: 'new' | 'search' }) {
  const { t, i18n } = useTranslation()
  const { tr } = useLang()
  const money = useMoney()
  const db = useDb()
  const PRODUCTS = db.products.filter((p) => p.active)
  const BRANDS = db.brands.filter((b) => b.active)
  const CATEGORIES = db.categories.filter((c) => c.active)
  const { cat } = useParams<{ cat?: string }>()
  const [params, setParams] = useSearchParams()
  const q = (params.get('q') ?? '').trim().toLowerCase()
  const PAGE = 48 // nombre de produits affichés à la fois (le catalogue compte plusieurs milliers de références)
  const [shown, setShown] = useState(PAGE)

  const [brands, setBrands] = useState<number[]>([])
  // plafond du curseur = prix le plus élevé du catalogue (arrondi) : aucun produit n'est masqué par défaut
  const MAX = useMemo(() => Math.max(5000, Math.ceil(Math.max(0, ...PRODUCTS.map((p) => p.price)) / 5000) * 5000), [PRODUCTS])
  const [maxPriceRaw, setMaxPrice] = useState<number | null>(null)
  const maxPrice = Math.min(maxPriceRaw ?? MAX, MAX)
  const [inStock, setInStock] = useState(false)
  const [sort, setSort] = useState<Sort>('featured')
  const [open, setOpen] = useState(false)
  const [catFilter, setCatFilter] = useState<string>('')

  const category = CATEGORIES.find((c) => c.key === cat)
  const activeCat = category?.key ?? (catFilter || undefined)
  // sous-catégories de la catégorie affichée (filtre par puces, adresse /c/creme?sub=peau-seche)
  const activeCatObj = CATEGORIES.find((c) => c.key === activeCat)
  const SUBS = activeCatObj ? db.subcategories.filter((s) => s.active && s.categoryId === activeCatObj.id) : []
  const activeSub = SUBS.find((s) => s.key === params.get('sub'))
  const pickSub = (key: string | null) => setParams((cur) => { const n = new URLSearchParams(cur); if (key) n.set('sub', key); else n.delete('sub'); return n }, { replace: true })

  const list = useMemo(() => {
    let l = PRODUCTS.filter((p) => {
      if (mode === 'new' && !p.isNew) return false
      if (activeCat && p.cat !== activeCat) return false
      if (activeSub && p.sub !== activeSub.id) return false
      if (brands.length && !brands.includes(p.brandId)) return false
      if (p.price > maxPrice) return false
      if (inStock && p.stock === 0) return false
      // la recherche couvre aussi la catégorie et la sous-catégorie (« crème peau sèche »)
      if (q && !matchesWords(productHaystack(p, db), q)) return false
      return true
    })
    const by: Record<Sort, (a: (typeof l)[0], b: (typeof l)[0]) => number> = {
      featured: (a, b) => b.views - a.views,
      priceAsc: (a, b) => a.price - b.price,
      priceDesc: (a, b) => b.price - a.price,
      rating: (a, b) => b.rating - a.rating,
      popular: (a, b) => b.sold - a.sold,
    }
    l = [...l].sort(by[sort])
    return collapseGroups(l) // formats / teintes d'un même produit = une seule carte
  }, [mode, activeCat, activeSub, brands, maxPrice, inStock, q, sort, db.products, db.brands, db.categories, db.subcategories]) // eslint-disable-line react-hooks/exhaustive-deps

  // Analyse des recherches : on enregistre chaque mot-clé (et le nombre de résultats) une fois qu'il est saisi
  const rawQ = params.get('q') ?? ''
  const nResults = list.length
  useEffect(() => { setShown(PAGE) }, [list]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (mode !== 'search' || rawQ.trim().length < 2) return
    const id = setTimeout(() => { trackSession(); beacon('/api/track/search', { sessionKey: sessionKey(), q: rawQ, results: nResults, lang: i18n.resolvedLanguage }) }, 800)
    return () => clearTimeout(id)
  }, [mode, rawQ, nResults, i18n.resolvedLanguage])

  const title = mode === 'search' ? t('shop.searchTitle', { q: params.get('q') }) : mode === 'new' ? t('shop.newTitle') : category ? tr(category.name) : t('shop.edition')
  useSeo({
    ...(mode === 'search' ? { title: `${t('shop.title')} | ${db.settings.shopName}`, description: db.settings.seoDescription } : category ? seoFor('category', { category: tr(category.name) }) : seoFor(mode === 'new' ? 'new' : 'shop')),
    noindex: mode === 'search' || brands.length > 0 || !!activeSub,
  })
  const clear = () => {
    setBrands([])
    setMaxPrice(null)
    setInStock(false)
    setCatFilter('')
    pickSub(null)
  }

  return (
    <div className="container page">
      <Crumbs items={[{ label: t('shop.title'), to: '/shop' }, ...(category ? [{ label: tr(category.name) }] : [])]} />
      <h1 className="page__title">{title}</h1>
      {!category && mode !== 'new' && mode !== 'search' && <p className="page__sub">{t('shop.editionSub', { products: PRODUCTS.length, brands: db.brands.filter((b) => b.active).length })}</p>}

      {SUBS.length > 0 && (
        <nav className="subchips" aria-label={t('search.subcategories')}>
          <button className={`chip${!activeSub ? ' is-on' : ''}`} onClick={() => pickSub(null)}>{t('shop.allCats')}</button>
          {SUBS.map((s) => (
            <button key={s.id} className={`chip${activeSub?.id === s.id ? ' is-on' : ''}`} onClick={() => pickSub(s.key)} aria-pressed={activeSub?.id === s.id}>
              {tr(s.name)} <small>({PRODUCTS.filter((p) => p.sub === s.id).length})</small>
            </button>
          ))}
        </nav>
      )}

      <div className="shop">
        <button className="btn shop__toggle chip" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <Icon name="filter" size={16} /> {t('shop.filters')}
        </button>

        <aside className={`filters${open ? ' is-open' : ''}`} aria-label={t('shop.filters')}>
          {!category && (
            <fieldset>
              <legend>{t('shop.category')}</legend>
              <label><input type="radio" name="cat" checked={catFilter === ''} onChange={() => { setCatFilter(''); pickSub(null) }} /> {t('shop.allCats')}</label>
              {CATEGORIES.map((c) => (
                <label key={c.key}><input type="radio" name="cat" checked={catFilter === c.key} onChange={() => { setCatFilter(c.key); pickSub(null) }} /> {tr(c.name)}</label>
              ))}
            </fieldset>
          )}
          <fieldset>
            <legend>{t('shop.brand')}</legend>
            <div className="filters__scroll">
              {BRANDS.map((b) => (
                <label key={b.id}>
                  <input type="checkbox" checked={brands.includes(b.id)} onChange={() => setBrands((s) => (s.includes(b.id) ? s.filter((x) => x !== b.id) : [...s, b.id]))} /> {b.name}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{t('shop.maxPrice')} : {money(maxPrice)}</legend>
            <input type="range" min={1000} max={MAX} step={1000} value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)} aria-label={t('shop.price')} />
          </fieldset>
          <label className="filters__stock"><input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} /> {t('shop.inStockOnly')}</label>
          <button className="link-accent" onClick={clear}>{t('shop.clear')}</button>
        </aside>

        <section>
          <div className="shop__bar">
            <span>{t('shop.results', { count: list.length })}</span>
            <label className="shop__sort">
              {t('shop.sortBy')}
              <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {(['featured', 'priceAsc', 'priceDesc', 'rating', 'popular'] as Sort[]).map((s) => (
                  <option key={s} value={s}>{t(`shop.sort.${s}`)}</option>
                ))}
              </select>
            </label>
          </div>

          {list.length === 0 ? (
            <div className="empty">
              <p>{t('shop.noResults')}</p>
              <button className="btn btn-primary" onClick={clear}>{t('shop.clear')}</button>
            </div>
          ) : (
            <>
              <div className="grid3">
                {list.slice(0, shown).map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              {list.length > shown && (
                <p style={{ textAlign: 'center', marginTop: 'var(--space-6)' }}>
                  <button className="btn btn-primary" onClick={() => setShown((n) => n + PAGE)}>{t('shop.more', { n: list.length - shown })}</button>
                </p>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
