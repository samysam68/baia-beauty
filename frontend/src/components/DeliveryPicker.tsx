import { useTranslation } from 'react-i18next'
import { useCart } from '../hooks/useCart'
import { useMoney } from '../hooks/useMoney'
import { useDb } from '../db/store'
import type { Country } from '../db/types'
import './DeliveryPicker.css'

/** Choix du pays, de la wilaya et du mode de livraison (à domicile / au bureau) — partagé entre le panier et la commande. */
export default function DeliveryPicker({ error }: { error?: boolean }) {
  const { t } = useTranslation()
  const money = useMoney()
  const { shippingRates, settings } = useDb()
  const { delivery, setDelivery, subtotal, discount } = useCart()
  const regions = shippingRates.filter((r) => r.country === delivery.country && r.active)
  const rate = regions.find((r) => r.region === delivery.region)
  const after = subtotal - discount
  const fee = (type: 'home' | 'desk') => {
    if (!rate) return null
    const f = type === 'desk' ? rate.deskFee : rate.homeFee
    return f === 0 || after >= settings.freeShippingThreshold ? 0 : f
  }
  const label = (v: number | null) => (v === null ? '—' : v === 0 ? t('cart.free') : money(v))

  return (
    <div className="dpick">
      <div className="dpick__row">
        <label className="field">
          <span>{t('checkout.country')}</span>
          <select value={delivery.country} onChange={(e) => setDelivery({ country: e.target.value as Country })}>
            <option value="DZ">{t('checkout.dz')}</option>
            <option value="TN">{t('checkout.tn')}</option>
          </select>
        </label>
        <label className="field">
          <span>{t('checkout.region')} *</span>
          <select name="region" value={delivery.region} onChange={(e) => setDelivery({ region: e.target.value })} aria-invalid={!!error}>
            <option value="" disabled>{t('checkout.choose')}</option>
            {regions.map((r) => <option key={r.id} value={r.region}>{r.region}</option>)}
          </select>
          {error && <span className="err" role="alert">{t('common.required')}</span>}
        </label>
      </div>
      <fieldset className="dpick__modes" disabled={!rate}>
        <legend>{t('delivery.mode')}</legend>
        {(['home', 'desk'] as const).map((m) => (
          <label key={m} className={`dpick__mode${delivery.type === m ? ' is-on' : ''}`}>
            <input type="radio" name="deliveryType" value={m} checked={delivery.type === m} onChange={() => setDelivery({ type: m })} />
            <span className="dpick__txt"><strong>{t(`delivery.${m}`)}</strong><small>{t(`delivery.${m}Hint`)}</small></span>
            <span className={`dpick__price${fee(m) === 0 ? ' free' : ''}`}>{label(fee(m))}</span>
          </label>
        ))}
        {!rate && <p className="dpick__hint">{t('delivery.pickRegion')}</p>}
        {rate && <p className="dpick__hint">{t('delivery.days', { min: rate.daysMin, max: rate.daysMax })}</p>}
      </fieldset>
    </div>
  )
}
