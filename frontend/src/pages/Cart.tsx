import DeliveryPicker from '../components/DeliveryPicker'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ProductCard from '../components/ProductCard'
import Icon from '../components/Icon'
import { useCart } from '../hooks/useCart'
import { useMoney } from '../hooks/useMoney'
import { useDb } from '../db/store'
import { useSeo } from '../seo'
import './Cart.css'

export default function Cart() {
  const { t } = useTranslation()
  const money = useMoney()
  const db = useDb()
  const cart = useCart()
  const { detailed, subtotal, discount, shipping, freeShipping, total, tax, count, setQty, remove, promo, applyPromo, removePromo, threshold } = cart
  useSeo({ title: `${t('cart.title')} | ${db.settings.shopName}`, noindex: true })
  const [code, setCode] = useState('')
  const [promoMsg, setPromoMsg] = useState<'ok' | 'ko' | null>(null)
  const [sample, setSample] = useState<number | null>(null)

  if (cart.empty) {
    return (
      <div className="container empty">
        <Icon name="bag" size={40} />
        <h2>{t('cart.empty')}</h2>
        <p>{t('cart.emptyText')}</p>
        <Link to="/shop" className="btn btn-primary">{t('cart.continue')}</Link>
      </div>
    )
  }

  const left = Math.max(0, threshold - (subtotal - discount))
  const progress = threshold ? Math.min(100, ((subtotal - discount) / threshold) * 100) : 100
  const suggestions = db.products.filter((p) => p.active && !detailed.some((l) => l.id === p.id)).slice(0, 4)
  const samples = db.samples.filter((s) => s.active && s.stock > 0)

  return (
    <div className="container cart">
      <div className="cart__head">
        <h1 className="cart__title">{t('cart.title')} ({count})</h1>
        <div className="progress" aria-live="polite">
          <div className="progress__labels">
            <span className="progress__accent">{left > 0 ? t('cart.almostThere') : t('cart.freeUnlocked')}</span>
            {left > 0 && <span>{t('cart.leftForFree', { amount: money(left) })}</span>}
          </div>
          <div className="progress__bar" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress__fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      <div className="cart__layout">
        <section>
          <div className="lines__head">
            <span>{t('cart.product')}</span>
            <span>{t('cart.quantity')}</span>
            <span>{t('cart.price')}</span>
            <span>{t('cart.total')}</span>
          </div>

          {detailed.map(({ key, qty, product, price, shade, size }) => (
            <div className="line" key={key}>
              <div className="line__product">
                <Link to={`/p/${product.id}`}><img className="line__img" src={product.img} alt="" /></Link>
                <div>
                  <p className="eyebrow">{db.brands.find((b) => b.id === product.brandId)?.name}</p>
                  <Link to={`/p/${product.id}`} className="line__name">{product.name}</Link>
                  {(shade || size) && <p className="line__variant">{[shade && `${t('product.shade')}: ${shade}`, size && `${t('product.size')}: ${size}`].filter(Boolean).join(' · ')}</p>}
                  {product.stock < qty && <p className="err">{t('product.lowStock', { count: product.stock })}</p>}
                </div>
              </div>
              <div className="qty" aria-label={t('cart.quantity')}>
                <button onClick={() => setQty(key, qty - 1)} aria-label="−">−</button>
                <span>{qty}</span>
                <button onClick={() => setQty(key, qty + 1)} aria-label="+">+</button>
              </div>
              <span className="line__price">{money(price)}</span>
              <div className="line__total">
                <strong>{money(price * qty)}</strong>
                <button className="line__remove" onClick={() => remove(key)}>{t('cart.remove')}</button>
              </div>
            </div>
          ))}

          {samples.length > 0 && (
            <div className="samples">
              <div className="samples__head">
                <h2>{t('cart.sampleTitle')}</h2>
                <Link to="/shop" className="link-accent">{t('cart.viewAll')}</Link>
              </div>
              <div className="samples__row">
                {samples.map((s) => (
                  <button className={`sample${sample === s.id ? ' is-on' : ''}`} key={s.id} onClick={() => { const v = sample === s.id ? null : s.id; setSample(v); try { sessionStorage.setItem('baia-sample', v ? String(v) : '') } catch { /* ignore */ } }} aria-pressed={sample === s.id}>
                    <span className="sample__img"><img src={s.img} alt="" /></span>
                    <strong>{s.name}</strong>
                    <small>{s.note}</small>
                    <span className="sample__plus">{sample === s.id ? '✓' : '+'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <aside className="summary">
          <h2>{t('cart.summary')}</h2>
          <dl>
            <div><dt>{t('cart.subtotal')}</dt><dd>{money(subtotal)}</dd></div>
            {discount > 0 && <div><dt>{t('cart.discount')} ({promo})</dt><dd className="free">−{money(discount)}</dd></div>}
            <div><dt>{t('cart.shipping')}</dt><dd className={freeShipping ? 'free' : ''}>{freeShipping ? t('cart.free') : money(shipping)}</dd></div>
            <div><dt>{t('cart.tax')}</dt><dd>{money(tax)}</dd></div>
          </dl>
          <div className="summary__delivery"><h3>{t('delivery.title')}</h3><DeliveryPicker /></div>
          <details className="promo" open={!!promo}>
            <summary>{t('cart.promo')}</summary>
            <form onSubmit={async (e) => { e.preventDefault(); try { setPromoMsg((await applyPromo(code, subtotal)).ok ? 'ok' : 'ko') } catch { setPromoMsg('ko') } }} className="promo__row">
              <input className="input" value={code} onChange={(e) => setCode(e.target.value)} aria-label={t('cart.promo')} placeholder="BAIA10" />
              <button className="btn btn-primary" type="submit">{t('cart.apply')}</button>
            </form>
            {promo && <button className="line__remove" onClick={() => { removePromo(); setPromoMsg(null) }}>{t('cart.remove')} {promo}</button>}
            {promoMsg && <p className={promoMsg === 'ok' ? 'free' : 'err'} role="status">{promoMsg === 'ok' ? t('cart.promoOk') : t('cart.promoKo')}</p>}
          </details>
          <div className="summary__total">
            <span>{t('cart.total')}</span>
            <strong>{money(total)}</strong>
          </div>
          <Link to="/checkout" className="btn btn-primary btn-block">{t('cart.checkout')} →</Link>
          <p className="summary__secure">{t('cart.secure')}</p>
          <p className="summary__help"><Icon name="user" size={14} /> {t('cart.help')}</p>
        </aside>
      </div>

      <section className="look">
        <h2 className="section__title">{t('cart.completeLook')}</h2>
        <div className="grid4">
          {suggestions.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
      </section>
    </div>
  )
}
