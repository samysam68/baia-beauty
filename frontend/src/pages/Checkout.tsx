import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Icon from '../components/Icon'
import OrderDoc from '../components/OrderDoc'
import { useCart } from '../hooks/useCart'
import { useMoney } from '../hooks/useMoney'
import { useStore } from '../hooks/useStore'
import { ApiError, api } from '../api'
import { placeOrder, useDb } from '../db/store'
import { sessionKey, trackEvent } from '../track'
import DeliveryPicker from '../components/DeliveryPicker'
import type { Order } from '../db/types'
import type { Settings } from '../db/types'
import './Checkout.css'

export default function Checkout() {
  const { t } = useTranslation()
  const money = useMoney()
  const navigate = useNavigate()
  const { user } = useStore()
  const cart = useCart()
  const country = cart.delivery.country
  const deliveryType = cart.delivery.type
  const desk = deliveryType === 'desk'
  const { detailed, subtotal, discount, shipping, freeShipping, total, clear, promo } = cart
  const [errors, setErrors] = useState<Record<string, boolean>>({})
  const [stockErr, setStockErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const settings = useDb().settings
  const formRef = useRef<HTMLFormElement>(null)
  // Vérification du téléphone par SMS (code OTP) — activable dans Back-office > Paramètres
  const [otp, setOtp] = useState<{ sent: boolean; token: string | null; dev: string | null; msg: string | null; err: string | null; busy: boolean }>({ sent: false, token: null, dev: null, msg: null, err: null, busy: false })
  const phoneVal = () => String(new FormData(formRef.current!).get('phone') ?? '').trim()
  const sendOtp = async () => {
    setOtp((o) => ({ ...o, busy: true, err: null, msg: null }))
    try {
      const r = await api<{ expiresIn: number; devCode: string | null }>('POST', '/api/otp/send', { phone: phoneVal(), country })
      setOtp((o) => ({ ...o, sent: true, busy: false, dev: r.devCode, msg: t('checkout.otpSent'), token: null }))
    } catch (e) { setOtp((o) => ({ ...o, busy: false, err: e instanceof ApiError ? e.message : 'Erreur' })) }
  }
  const verifyOtp = async () => {
    const code = String(new FormData(formRef.current!).get('otpcode') ?? '').trim()
    setOtp((o) => ({ ...o, busy: true, err: null }))
    try {
      const r = await api<{ token: string }>('POST', '/api/otp/verify', { phone: phoneVal(), country, code })
      setOtp((o) => ({ ...o, busy: false, token: r.token, msg: null }))
    } catch (e) { setOtp((o) => ({ ...o, busy: false, err: e instanceof ApiError ? e.message : 'Erreur' })) }
  }
  useEffect(() => { trackEvent('begin_checkout') }, [])

  if (cart.empty) {
    return (
      <div className="container empty">
        <h2>{t('checkout.empty')}</h2>
        <Link to="/shop" className="btn btn-primary">{t('cart.continue')}</Link>
      </div>
    )
  }

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const missing: Record<string, boolean> = {}
    for (const k of desk ? ['name', 'phone', 'region'] : ['name', 'phone', 'region', 'address']) if (!String(f.get(k) ?? '').trim()) missing[k] = true
    if (!/^[+\d][\d\s.-]{7,}$/.test(String(f.get('phone') ?? '').trim())) missing.phone = true
    setErrors(missing)
    if (Object.keys(missing).length) return
    if (settings.otpCheckout && !otp.token) { setOtp((o) => ({ ...o, err: t('checkout.otpRequired') })); return }

    let sampleId: number | undefined
    try { sampleId = Number(sessionStorage.getItem('baia-sample')) || undefined } catch { /* ignore */ }
    setBusy(true); setStockErr(null)
    try {
      // Commande réelle : le serveur recalcule prix, promo, livraison, TVA et vérifie/décrémente le stock.
      const order = await placeOrder({
        customer: String(f.get('name')).trim(), phone: String(f.get('phone')).trim(),
        email: String(f.get('email') || user?.email || '').trim() || undefined, country, region: String(f.get('region')), deliveryType,
        address: desk ? `${t('delivery.desk')} — ${String(f.get('region'))}` : String(f.get('address')).trim(), notes: String(f.get('notes') ?? '').trim() || undefined,
        lines: detailed.map((l) => ({ productId: l.id, qty: l.qty, shade: l.shade, size: l.size })), promo: promo ?? undefined, sampleId, sessionKey: sessionKey(), otpToken: otp.token ?? undefined,
      })
      clear()
      navigate('/order/success', { state: { order } })
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.errors.stock || err.status === 409) setStockErr(err.errors.stock ?? err.message)
        else setErrors(Object.fromEntries(Object.keys(err.errors).map((k) => [k === 'customer' ? 'name' : k, true])))
        if (!Object.keys(err.errors).length) setStockErr(err.message)
      } else setStockErr('Erreur réseau, réessayez.')
    } finally { setBusy(false) }
  }

  const err = (k: string) => errors[k] && <span className="err" role="alert">{t('common.required')}</span>

  return (
    <div className="container page">
      <h1 className="page__title">{t('checkout.title')}</h1>
      <form className="co" onSubmit={onSubmit} noValidate ref={formRef}>
        <div className="co__main">
          <section className="card co__block">
            <h2>{t('checkout.contact')}</h2>
            <label className="field"><span>{t('checkout.fullName')} *</span><input name="name" autoComplete="name" defaultValue={user?.name} aria-invalid={!!errors.name} maxLength={120} />{err('name')}</label>
            <div className="co__two">
              <label className="field"><span>{t('checkout.phone')} *</span><input name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="05 / 06 / 07 …" aria-invalid={!!errors.phone} maxLength={20} />{err('phone')}</label>
              <label className="field"><span>{t('checkout.email')}</span><input name="email" type="email" autoComplete="email" defaultValue={user?.email} maxLength={150} /></label>
            </div>
          </section>

          {settings.otpCheckout && (
            <section className="card co__block otp">
              <h2>{t('checkout.otpTitle')}</h2>
              <p className="muted">{t('checkout.otpText')}</p>
              {otp.token ? <p className="free" role="status"><strong>{t('checkout.otpVerified')}</strong></p> : (
                <>
                  <div className="otp__row">
                    <button type="button" className="btn chip" onClick={sendOtp} disabled={otp.busy}>{otp.sent ? t('checkout.otpResend') : t('checkout.otpSend')}</button>
                    {otp.sent && <input name="otpcode" inputMode="numeric" maxLength={6} placeholder={t('checkout.otpCode')} aria-label={t('checkout.otpCode')} autoComplete="one-time-code" />}
                    {otp.sent && <button type="button" className="btn btn-primary" onClick={verifyOtp} disabled={otp.busy}>{t('checkout.otpVerify')}</button>}
                  </div>
                  {otp.msg && <p className="muted" role="status">{otp.msg}</p>}
                  {otp.dev && <p className="otp__dev">{t('checkout.otpDev', { code: otp.dev })}</p>}
                </>
              )}
              {otp.err && <p className="err" role="alert">{otp.err}</p>}
            </section>
          )}

          <section className="card co__block">
            <h2>{t('checkout.delivery')}</h2>
            <DeliveryPicker error={errors.region} />
            {!desk && <label className="field"><span>{t('checkout.address')} *</span><textarea name="address" rows={2} autoComplete="street-address" aria-invalid={!!errors.address} maxLength={400} />{err('address')}</label>}
            {desk && <p className="dpick__hint">{t('delivery.deskNote')}</p>}
            <label className="field"><span>{t('checkout.notes')}</span><textarea name="notes" rows={2} maxLength={300} /></label>
          </section>

          <section className="card co__block">
            <h2>{t('checkout.payment')}</h2>
            <label className="pay is-on">
              <input type="radio" name="pay" defaultChecked />
              <Icon name="cash" />
              <span><strong>{t('checkout.cod')}</strong><small>{t('checkout.codText')}</small></span>
            </label>
            <label className="pay is-disabled">
              <input type="radio" name="pay" disabled />
              <Icon name="shield" />
              <span><strong>{t('checkout.online')}</strong><small>{t('checkout.soon')}</small></span>
            </label>
          </section>
        </div>

        <aside className="summary co__summary">
          <h2>{t('checkout.summary')}</h2>
          <ul className="co__items">
            {detailed.map((l) => (
              <li key={l.key}>
                <img src={l.product.img} alt="" />
                <span>{l.product.name}<small>× {l.qty}{l.shade ? ` · ${l.shade}` : ''}{l.size ? ` · ${l.size}` : ''}</small></span>
                <strong>{money(l.price * l.qty)}</strong>
              </li>
            ))}
          </ul>
          <dl>
            <div><dt>{t('cart.subtotal')}</dt><dd>{money(subtotal)}</dd></div>
            {discount > 0 && <div><dt>{t('cart.discount')}</dt><dd className="free">−{money(discount)}</dd></div>}
            <div><dt>{t('cart.shipping')}</dt><dd className={freeShipping ? 'free' : ''}>{freeShipping ? t('cart.free') : money(shipping)}</dd></div>
          </dl>
          <div className="summary__total"><span>{t('cart.total')}</span><strong>{money(total)}</strong></div>
          {stockErr && <p className="err" role="alert">{stockErr}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{t('checkout.place')}</button>
          <p className="summary__secure">{t('checkout.terms')}</p>
        </aside>
      </form>
    </div>
  )
}

export function OrderSuccess() {
  const { t } = useTranslation()
  const money = useMoney()
  const { state } = useLocation() as { state: { order?: Order } | null }
  const order = state?.order
  if (!order) return <Navigate to="/" replace />
  return (
    <div className="container empty success">
      <span className="success__ico"><Icon name="check" size={34} /></span>
      <h1 className="page__title">{t('checkout.successTitle')}</h1>
      <p>{t('checkout.successText')}</p>
      <p>{t('checkout.sms')}</p>
      <p className="success__no">{t('checkout.orderNo')} <strong>{order.number}</strong> · {money(order.total)}</p>
      <div className="success__actions">
        <Link to={`/order/slip/${order.id}?t=${order.token}`} className="btn chip" target="_blank">{t('checkout.slip')}</Link>
        <Link to="/shop" className="btn btn-primary">{t('checkout.backShop')}</Link>
      </div>
    </div>
  )
}

/** Bon de commande imprimable pour le client : accessible uniquement avec le jeton secret de la commande. */
export function OrderSlip() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const [data, setData] = useState<{ order: Order; settings: Settings } | 'error' | null>(null)
  useEffect(() => {
    let alive = true
    api<{ order: Order; settings: Settings }>('GET', `/api/orders/${id}/slip?t=${encodeURIComponent(sp.get('t') ?? '')}`).then((d) => alive && setData(d)).catch(() => alive && setData('error'))
    return () => { alive = false }
  }, [id, sp])
  if (data === null) return <p style={{ padding: 24 }}>…</p>
  if (data === 'error') return <Navigate to="/" replace />
  return <OrderDoc order={data.order} kind="order" settings={{ ...data.settings } as Settings} />
}
