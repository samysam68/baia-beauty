import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useCart } from '../hooks/useCart'
import { useMoney } from '../hooks/useMoney'
import { useStore } from '../hooks/useStore'
import { useDb } from '../db/store'
import type { Product } from '../db/types'
import { baseName, kindOf, siblingsOf } from '../db/variants'
import Icon from './Icon'
import Stars from './Stars'
import { pulse } from './motion'
import './ProductCard.css'

/**
 * Carte produit. Si le produit a des variantes (formats d'un parfum, teintes d'un maquillage), la carte les représente
 * toutes : nom commun, « À partir de » le prix le plus bas, « 3 formats » / « 31 teintes », rupture seulement si tout est épuisé.
 * `fx` (accueil) : bascule 3D du visuel au survol (le dos reprend marque, nom, prix) + pulsation du favori.
 */
export default function ProductCard({ product, fx = false }: { product: Product; fx?: boolean }) {
  const { t } = useTranslation()
  const money = useMoney()
  const { add } = useCart()
  const { wishlist, toggleWish } = useStore()
  const { brands, products } = useDb()
  const brand = brands.find((b) => b.id === product.brandId)
  const wished = wishlist.includes(product.id)

  const sibs = siblingsOf(product, products)
  const multi = sibs.length > 1
  const name = multi ? baseName(product.name) : product.name
  const prices = multi ? sibs.map((s) => s.price) : product.sizes.length ? product.sizes.map((s) => s.price) : [product.price]
  const from = Math.min(...prices)
  const fromLabel = prices.some((p) => p !== from)
  const inStock = multi ? sibs.some((s) => s.stock > 0) : product.stock > 0
  // le produit affiché sur la carte : la variante en stock la moins chère (sinon la première)
  const target = multi ? [...sibs].filter((s) => s.stock > 0).sort((a, b) => a.price - b.price)[0] ?? product : product
  const simple = !multi && !product.shades.length && !product.sizes.length
  const variantsHint = multi ? t(kindOf(sibs) === 'format' ? 'product.nFormats' : 'product.nShades', { count: sibs.length }) : ''

  return (
    <article className="pcard">
      <div className="pcard__media">
        <Link to={`/p/${target.id}`} className={`pcard__imglink${fx ? ' flip' : ''}`} aria-label={name}>
          <img className={fx ? 'flip__face--front' : undefined} src={product.img} alt={`${brand?.name} ${name}`} loading="lazy" />
          {fx && (
            <span className="flip__face--back" aria-hidden="true">
              {brand && <span className="flip__brand">{brand.name}</span>}
              <span className="flip__title">{name}</span>
              <span className="flip__meta">{fromLabel ? `${t('common.from')} ` : ''}{money(from)}</span>
              {variantsHint && <span className="flip__hint">{variantsHint}</span>}
              {!inStock && <span className="flip__hint">{t('product.outOfStock')}</span>}
            </span>
          )}
        </Link>
        {product.badge && <span className={`pcard__badge pcard__badge--${product.badge}`}>{t(`product.${product.badge}`)}</span>}
        <button className={`pcard__wish${wished ? ' is-on' : ''}`} onClick={(e) => { toggleWish(product.id); if (fx) pulse(e.currentTarget) }} aria-pressed={wished} aria-label={t('product.wish')}>
          <Icon name="heart" size={18} fill={wished} />
        </button>
        {inStock &&
          (simple ? (
            <button className="pcard__quick" onClick={() => add(product.id)}>{t('product.add')}</button>
          ) : (
            <Link className="pcard__quick" to={`/p/${target.id}`}>{t('product.add')}</Link>
          ))}
      </div>
      <Link to={`/b/${product.brandId}`} className="eyebrow pcard__brand">{brand?.name}</Link>
      <h3 className="pcard__name"><Link to={`/p/${target.id}`}>{name}</Link></h3>
      <Stars value={product.rating} count={product.reviews} />
      <p className="pcard__price">
        {fromLabel && <small>{t('common.from')} </small>}
        {money(from)}
        {!multi && product.oldPrice && <s>{money(product.oldPrice)}</s>}
      </p>
      {variantsHint && <p className="pcard__variants">{variantsHint}</p>}
      {!inStock && <p className="pcard__oos">{t('product.outOfStock')}</p>}
    </article>
  )
}
