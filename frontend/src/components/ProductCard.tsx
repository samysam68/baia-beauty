import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useCart } from '../hooks/useCart'
import { useMoney } from '../hooks/useMoney'
import { useStore } from '../hooks/useStore'
import { useDb } from '../db/store'
import type { Product } from '../db/types'
import Icon from './Icon'
import Stars from './Stars'
import { pulse } from './motion'
import './ProductCard.css'

/** `fx` (accueil) : bascule 3D du visuel au survol (le dos reprend marque, nom, prix) + pulsation du favori. */
export default function ProductCard({ product, fx = false }: { product: Product; fx?: boolean }) {
  const { t } = useTranslation()
  const money = useMoney()
  const { add } = useCart()
  const { wishlist, toggleWish } = useStore()
  const { brands } = useDb()
  const brand = brands.find((b) => b.id === product.brandId)
  const wished = wishlist.includes(product.id)
  const simple = !product.shades.length && !product.sizes.length
  const from = product.sizes.length ? Math.min(...product.sizes.map((s) => s.price)) : product.price

  return (
    <article className="pcard">
      <div className="pcard__media">
        <Link to={`/p/${product.id}`} className={`pcard__imglink${fx ? ' flip' : ''}`} aria-label={product.name}>
          <img className={fx ? 'flip__face--front' : undefined} src={product.img} alt={`${brand?.name} ${product.name}`} loading="lazy" />
          {fx && (
            <span className="flip__face--back" aria-hidden="true">
              {brand && <span className="flip__brand">{brand.name}</span>}
              <span className="flip__title">{product.name}</span>
              <span className="flip__meta">{product.sizes.length > 0 ? `${t('common.from')} ` : ''}{money(from)}</span>
              {product.stock === 0 && <span className="flip__hint">{t('product.outOfStock')}</span>}
            </span>
          )}
        </Link>
        {product.badge && <span className={`pcard__badge pcard__badge--${product.badge}`}>{t(`product.${product.badge}`)}</span>}
        <button className={`pcard__wish${wished ? ' is-on' : ''}`} onClick={(e) => { toggleWish(product.id); if (fx) pulse(e.currentTarget) }} aria-pressed={wished} aria-label={t('product.wish')}>
          <Icon name="heart" size={18} fill={wished} />
        </button>
        {product.stock > 0 &&
          (simple ? (
            <button className="pcard__quick" onClick={() => add(product.id)}>{t('product.add')}</button>
          ) : (
            <Link className="pcard__quick" to={`/p/${product.id}`}>{t('product.add')}</Link>
          ))}
      </div>
      <Link to={`/b/${product.brandId}`} className="eyebrow pcard__brand">{brand?.name}</Link>
      <h3 className="pcard__name"><Link to={`/p/${product.id}`}>{product.name}</Link></h3>
      <Stars value={product.rating} count={product.reviews} />
      <p className="pcard__price">
        {product.sizes.length > 0 && <small>{t('common.from')} </small>}
        {money(from)}
        {product.oldPrice && <s>{money(product.oldPrice)}</s>}
      </p>
      {product.stock === 0 && <p className="pcard__oos">{t('product.outOfStock')}</p>}
    </article>
  )
}
