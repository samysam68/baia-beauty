// Logique métier pure (prix, promo, livraison, TVA) — partagée boutique + back-office.
// Sera reprise côté serveur (Symfony) : le front ne doit jamais être la source de vérité des prix.
import type { DbState, Product, Promo, Country } from './types'

export const money = (n: number) => Math.round(n * 100) / 100

export function lineUnitPrice(p: Product, size?: string) {
  return (size && p.sizes.find((s) => s.label === size)?.price) || p.price
}

export interface PromoResult { ok: boolean; discount: number; reason?: 'unknown' | 'inactive' | 'expired' | 'min' | 'used' | 'first' }

export function evalPromo(promos: Promo[], code: string, subtotal: number, hasPreviousOrder = false, now = new Date()): PromoResult & { promo?: Promo } {
  const promo = promos.find((p) => p.code.toUpperCase() === code.trim().toUpperCase())
  if (!promo) return { ok: false, discount: 0, reason: 'unknown' }
  if (!promo.active) return { ok: false, discount: 0, reason: 'inactive', promo }
  const day = now.toISOString().slice(0, 10)
  if ((promo.start && day < promo.start) || (promo.end && day > promo.end)) return { ok: false, discount: 0, reason: 'expired', promo }
  if (promo.maxUses != null && promo.used >= promo.maxUses) return { ok: false, discount: 0, reason: 'used', promo }
  if (subtotal < promo.minOrder) return { ok: false, discount: 0, reason: 'min', promo }
  if (promo.firstOrderOnly && hasPreviousOrder) return { ok: false, discount: 0, reason: 'first', promo }
  const raw = promo.type === 'percent' ? (subtotal * promo.value) / 100 : promo.value
  return { ok: true, discount: money(Math.min(subtotal, raw)), promo }
}

export function shippingFor(s: Pick<DbState, 'shipping' | 'settings'>, country: Country, amountAfterDiscount: number) {
  const zone = s.shipping.find((z) => z.country === country && z.active)
  if (!zone) {
    const free = amountAfterDiscount >= s.settings.freeShippingThreshold
    return { fee: free ? 0 : s.settings.defaultShippingFee, free, daysMin: 2, daysMax: 4, threshold: s.settings.freeShippingThreshold }
  }
  if (zone.mode === 'free') return { fee: 0, free: true, daysMin: zone.daysMin, daysMax: zone.daysMax, threshold: 0 }
  if (zone.mode === 'fixed') return { fee: zone.fee, free: zone.fee === 0, daysMin: zone.daysMin, daysMax: zone.daysMax, threshold: 0 }
  const free = amountAfterDiscount >= zone.threshold
  return { fee: free ? 0 : zone.fee, free, daysMin: zone.daysMin, daysMax: zone.daysMax, threshold: zone.threshold }
}

/** Livraison par wilaya (à domicile / au bureau) ; retombe sur les règles par pays tant qu'aucune wilaya n'est choisie. */
export function shippingForRegion(s: Pick<DbState, 'shipping' | 'shippingRates' | 'settings'>, country: Country, region: string, type: 'home' | 'desk', amountAfterDiscount: number) {
  const r = region ? s.shippingRates.find((x) => x.country === country && x.region === region && x.active) : undefined
  if (!r) return { ...shippingFor(s, country, amountAfterDiscount), known: false }
  const fee = type === 'desk' ? r.deskFee : r.homeFee
  const free = fee === 0 || amountAfterDiscount >= s.settings.freeShippingThreshold
  return { fee: free ? 0 : fee, free, daysMin: r.daysMin, daysMax: r.daysMax, threshold: s.settings.freeShippingThreshold, known: true }
}

/** TVA contenue dans un total TTC. */
export const vatIncluded = (total: number, vatRate: number) => money(total - total / (1 + vatRate / 100))

export const STATUS_LABEL: Record<string, string> = {
  pending: 'En attente', confirmed: 'Confirmée', shipped: 'Expédiée', delivered: 'Livrée', cancelled: 'Annulée', returned: 'Retournée',
}
export const STATUS_FLOW = ['pending', 'confirmed', 'shipped', 'delivered'] as const
