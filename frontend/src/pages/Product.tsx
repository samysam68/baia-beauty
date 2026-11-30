import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Product as ProductT } from '../db/types'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Crumbs from '../components/Crumbs'
import Icon from '../components/Icon'
import ProductCard from '../components/ProductCard'
import Stars from '../components/Stars'
import { useCart } from '../hooks/useCart'
import { useLang, useMoney } from '../hooks/useMoney'
import { useStore } from '../hooks/useStore'
import ProductReviews from '../components/ProductReviews'
import { seoFor, useSeo } from '../seo'
import { trackEvent } from '../track'
import { lineUnitPrice } from '../db/logic'
import { baseName, collapseGroups, kindOf, siblingsOf, variantLabel } from '../db/variants'
import { useDb } from '../db/store'
import './Product.css'

export default function Product() {
  const { id } = useParams()
  const db = useDb()
  const product = db.products.find((p) => p.id === Number(id) && p.active)
  if (!product) return <NotFoundProduct />
  // key = remet à zéro les choix (teinte/taille/qté) quand on change de produit
  return <ProductView key={product.id} productId={product.id} />
}

function NotFoundProduct() {
  const { t } = useTranslation()
  return (
    <div className="container empty">
      <h2>{t('product.notFound')}</h2>
      <Link to="/shop" className="btn btn-primary">{t('shop.title')}</Link>
    </div>
  )
}

function ProductView({ productId }: { productId: number }) {
  const db = useDb()
  const base = db.products.find((p) => p.id === productId)!
  // Le catalogue ne contient qu'une liste allégée : la fiche complète (textes, galerie) est chargée à l'ouverture
  const [full, setFull] = useState<ProductT | null>(null)
  useEffect(() => {
    let ok = true
    setFull(null)
    api<{ product: ProductT }>('GET', `/api/products/${productId}`).then((r) => { if (ok) setFull(r.product) }).catch(() => undefined)
    return () => { ok = false }
  }, [productId])
  const product = full ?? base
  const { t, i18n } = useTranslation()
  const { tr, lang } = useLang()
  const money = useMoney()
  const { add } = useCart()
  const { wishlist, toggleWish } = useStore()
  const brand = db.brands.find((b) => b.id === product.brandId)
  const category = db.categories.find((c) => c.key === product.cat)
  // Variantes (formats d'un parfum, teintes d'un maquillage) : chaque variante est un produit ; on passe de l'une à l'autre sans remonter en haut de page
  const navigate = useNavigate()
  const sibs = siblingsOf(base, db.products)
  const multi = sibs.length > 1
  const vkind = kindOf(sibs)
  const vIndex = Math.max(0, sibs.findIndex((s) => s.id === productId))
  const pickVariant = (id: number) => { if (id !== productId) navigate(`/p/${id}`, { replace: true, state: { keepScroll: true } }) }
  const title = multi ? baseName(product.name) : product.name

  const [shade, setShade] = useState(product.shades?.[0]?.name)
  const [size, setSize] = useState(product.sizes?.[0]?.label)
  const [qty, setQty] = useState(1)
  const [added, setAdded] = useState(false)
  const [tab, setTab] = useState<'description' | 'howTo' | 'details'>('description')

  const [media, setMedia] = useState<'video' | number>(0)
  // Galerie = photos du produit uniquement (sans doublon) ; une photo dont le lien est cassé disparaît, et il reste l'image BAÏA par défaut
  const [badImgs, setBadImgs] = useState<string[]>([])
  const okImgs = Array.from(new Set([product.img, ...product.gallery])).filter((g) => g && !badImgs.includes(g)).slice(0, 6)
  const gallery = okImgs.length ? okImgs : ['/brand/placeholder.png']
  const markBad = (src: string) => setBadImgs((b) => (b.includes(src) ? b : [...b, src]))
  useEffect(() => { trackEvent('view_product', product.id) }, [product.id])
  const fromPrice = product.sizes.length ? Math.min(...product.sizes.map((x) => x.price)) : product.price
  useSeo({
    ...(() => { const f = seoFor('product', { name: product.name, brand: brand?.name, category: category ? tr(category.name) : '', price: Math.round(fromPrice).toLocaleString('fr-FR'), description: tr(product.desc).slice(0, 110) }); return { title: product.metaTitle || f.title, description: (product.metaDescription || f.description).slice(0, 300) } })(),
    image: product.img, type: 'product',
    jsonLd: {
      '@context': 'https://schema.org', '@type': 'Product', name: product.name, sku: product.sku, image: gallery.map((g) => (g.startsWith('http') ? g : location.origin + g)),
      description: tr(product.desc) || product.name, brand: { '@type': 'Brand', name: brand?.name },
      ...(product.reviews > 0 ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.rating, reviewCount: product.reviews } } : {}),
      offers: { '@type': 'Offer', url: location.origin + location.pathname, priceCurrency: db.settings.currency, price: String(fromPrice), availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
    },
  })

  const unitPrice = lineUnitPrice(product, size)
  const wished = wishlist.includes(product.id)
  const out = product.stock === 0

  // Date de livraison estimée si commande maintenant : J+2 (ouvrés approximés)
  const d = new Date()
  d.setDate(d.getDate() + (db.shipping.find((z) => z.country === 'DZ' && z.active)?.daysMax ?? 3))
  const delivery = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ-u-nu-latn' : i18n.language, { weekday: 'long', day: 'numeric', month: 'long' }).format(d)

  const other = (p: ProductT) => p.active && p.id !== product.id && (!product.group || p.group !== product.group)
  const routine = collapseGroups(db.products.filter((p) => other(p) && p.cat === product.cat)).slice(0, 4)
  const similar = collapseGroups(db.products.filter((p) => other(p) && !routine.includes(p))).slice(0, 4)

  const onAdd = () => {
    add(product.id, { shade, size, qty })
    setAdded(true)
    setTimeout(() => setAdded(false), 2000)
  }

  return (
    <div className="container page">
      <Crumbs items={[{ label: t('shop.title'), to: '/shop' }, ...(category ? [{ label: tr(category.name), to: `/c/${category.key}` }] : []), { label: title }]} />

      <div className="pdp">
        {/* Visuels */}
        <div className="pdp__gallery">
          {media === 'video' && product.video
            ? <video className="pdp__main" src={product.video} poster={product.img} controls autoPlay muted playsInline />
            : (() => { const cur = gallery[Math.min(typeof media === 'number' ? media : 0, gallery.length - 1)]; return <img className="pdp__main" src={cur} alt={`${brand?.name} ${product.name}`} onError={() => markBad(cur)} /> })()}
          <div className="pdp__thumbs">
            {gallery.length > 1 && gallery.map((src, i) => (
              <button type="button" key={src} className={media === i ? 'is-on' : ''} onClick={() => setMedia(i)} aria-label={`${product.name} ${i + 1}`}><img src={src} alt="" loading="lazy" onError={() => markBad(src)} /></button>
            ))}
            {product.video && <button type="button" className={`pdp__vid${media === 'video' ? ' is-on' : ''}`} onClick={() => setMedia('video')} aria-label={t('product.video')}><img src={product.img} alt="" /><span aria-hidden="true">▶</span></button>}
          </div>
          {product.img.includes('openbeautyfacts.org') && (
            <p className="muted" style={{ fontSize: 'var(--fs-xs)', marginTop: 'var(--space-2)' }}>
              Photo : <a href={`https://world.openbeautyfacts.org/product/${product.sku}`} target="_blank" rel="noreferrer noopener">Open Beauty Facts</a> (licence CC BY-SA)
            </p>
          )}
        </div>

        {/* Infos */}
        <div className="pdp__info">
          <Link to={`/b/${product.brandId}`} className="eyebrow">{brand?.name}</Link>
          <h1 className="pdp__title">{title}</h1>
          <a href="#reviews" className="pdp__rating"><Stars value={product.rating} count={product.reviews} /></a>

          <p className="pdp__price">
            {money(unitPrice)} {product.oldPrice && <s>{money(product.oldPrice)}</s>}
          </p>

          {/* Formats du même produit (ex. 50 / 100 / 200 ml) : choix direct sur la fiche */}
          {multi && vkind === 'format' && (
            <div className="pdp__opt">
              <p className="pdp__label">{t('product.format')} : <strong>{variantLabel(product, vIndex)}</strong></p>
              <div className="vformats" role="radiogroup" aria-label={t('product.format')}>
                {sibs.map((s, i) => (
                  <button type="button" key={s.id} role="radio" aria-checked={s.id === productId} onClick={() => pickVariant(s.id)}
                    className={`vformat${s.id === productId ? ' is-on' : ''}${s.stock === 0 ? ' is-out' : ''}`}>
                    <span className="vformat__radio" aria-hidden="true" />
                    <span className="vformat__label">{variantLabel(s, i)}{s.stock === 0 && <small>{t('product.outOfStock')}</small>}</span>
                    <span className="vformat__price">{s.oldPrice && <s>{money(s.oldPrice)}</s>}{money(s.price)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Teintes du même produit (rouge à lèvres, fond de teint…) : pastilles photo, ou couleur si elle est saisie */}
          {multi && vkind === 'shade' && (
            <div className="pdp__opt">
              <p className="pdp__label">{t('product.chooseShade')} : <strong>{variantLabel(product, vIndex)}</strong> <span className="vshades__count">({t('product.nShades', { count: sibs.length })})</span></p>
              <div className="vshades" role="radiogroup" aria-label={t('product.chooseShade')}>
                {sibs.map((s, i) => (
                  <button type="button" key={s.id} role="radio" aria-checked={s.id === productId} title={variantLabel(s, i)} aria-label={variantLabel(s, i)} onClick={() => pickVariant(s.id)}
                    className={`vshade${s.id === productId ? ' is-on' : ''}${s.stock === 0 ? ' is-out' : ''}`} style={s.vcolor ? { background: s.vcolor } : undefined}>
                    {!s.vcolor && <img src={s.img} alt="" loading="lazy" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          {product.shades.length > 0 && (
            <div className="pdp__opt">
              <p className="pdp__label">{t('product.shade')} : <strong>{shade}</strong></p>
              <div className="swatches" role="radiogroup" aria-label={t('product.shade')}>
                {product.shades.map((s) => (
                  <button key={s.name} role="radio" aria-checked={shade === s.name} aria-label={s.name} title={s.name}
                    className={`swatch${shade === s.name ? ' is-on' : ''}`} style={{ background: s.color }} onClick={() => setShade(s.name)} />
                ))}
              </div>
            </div>
          )}

          {product.sizes.length > 0 && (
            <div className="pdp__opt">
              <p className="pdp__label">{t('product.size')}</p>
              <div className="sizes" role="radiogroup" aria-label={t('product.size')}>
                {product.sizes.map((s) => (
                  <button key={s.label} role="radio" aria-checked={size === s.label} className={`chip${size === s.label ? ' is-on' : ''}`} onClick={() => setSize(s.label)}>
                    {s.label} · {money(s.price)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Stock + livraison */}
          <ul className="pdp__facts">
            <li className={out ? 'bad' : product.stock <= 5 ? 'warn' : 'good'}>
              <Icon name={out ? 'close' : 'check'} size={16} />
              {out ? t('product.outOfStock') : product.stock <= 5 ? t('product.lowStock', { count: product.stock }) : t('product.inStock')}
            </li>
            {!out && <li><Icon name="truck" size={16} /> {t('product.delivery', { date: delivery })}</li>}
          </ul>

          <div className="pdp__buy">
            <div className="qty" aria-label={t('product.qty')}>
              <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="−">−</button>
              <span>{qty}</span>
              <button onClick={() => setQty((q) => Math.min(product.stock || 1, q + 1))} aria-label="+">+</button>
            </div>
            <button className="btn btn-primary pdp__add" onClick={onAdd} disabled={out}>
              {added ? t('product.added') : t('product.add')}
            </button>
            <button className={`icon-btn pdp__wish${wished ? ' is-on' : ''}`} onClick={() => toggleWish(product.id)} aria-pressed={wished} aria-label={t('product.wish')}>
              <Icon name="heart" fill={wished} />
            </button>
          </div>

          <ul className="pdp__usp">
            <li><Icon name="cash" size={18} /> {t('product.cod')}</li>
            <li><Icon name="shield" size={18} /> {t('product.authentic')}</li>
            <li><Icon name="truck" size={18} /> {t('product.returns')}</li>
          </ul>

          <div className="tabs" role="tablist">
            {(['description', 'howTo', 'details'] as const).map((k) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{t(`product.${k}`)}</button>
            ))}
          </div>
          <p className="tabs__panel" role="tabpanel">{tab === 'description' ? tr(product.desc) || t('product.descText') : tab === 'howTo' ? tr(product.howTo) || t('product.howToText') : (product.details ? tr(product.details) : '') || t('product.detailsText')}</p>
        </div>
      </div>

      {/* Produits pour compléter la routine */}
      {routine.length > 0 && (
        <section className="section">
          <h2 className="section__title">{t('product.routine')}</h2>
          <div className="grid4">{routine.map((p) => <ProductCard key={p.id} product={p} />)}</div>
        </section>
      )}

      <ProductReviews product={product} />

      <section className="section">
        <h2 className="section__title">{t('product.similar')}</h2>
        <div className="grid4">{similar.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      </section>
    </div>
  )
}
