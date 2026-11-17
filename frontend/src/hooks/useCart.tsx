import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../api'
import { evalPromo, lineUnitPrice, money, shippingForRegion, vatIncluded } from '../db/logic'
import { useDb } from '../db/store'
import type { Country, DeliveryType, Promo } from '../db/types'
import { trackEvent } from '../track'

export interface Line {
  key: string
  id: number
  qty: number
  shade?: string
  size?: string
}

export interface Delivery { country: Country; region: string; type: DeliveryType }

interface CartCtx {
  delivery: Delivery
  setDelivery: (d: Partial<Delivery>) => void
  lines: Line[]
  count: number
  promo: string | null
  promoObj: Promo | null
  setQty: (key: string, qty: number) => void
  remove: (key: string) => void
  add: (id: number, opts?: { shade?: string; size?: string; qty?: number }) => void
  clear: () => void
  applyPromo: (code: string, subtotal: number) => Promise<{ ok: boolean; reason?: string | null }>
  removePromo: () => void
}

const Ctx = createContext<CartCtx | null>(null)
const KEY = 'baia-cart2'
const DKEY = 'baia-delivery'

function loadDelivery(): Delivery {
  try {
    const d = JSON.parse(localStorage.getItem(DKEY) ?? 'null')
    if (d && (d.country === 'DZ' || d.country === 'TN')) return { country: d.country, region: String(d.region ?? ''), type: d.type === 'desk' ? 'desk' : 'home' }
  } catch { /* ignore */ }
  return { country: 'DZ', region: '', type: 'home' }
}

function load(): Line[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return []
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<Line[]>(load)
  const [promoObj, setPromoObj] = useState<Promo | null>(null)
  const [delivery, setDeliveryState] = useState<Delivery>(loadDelivery)
  const promo = promoObj?.code ?? null

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(lines)) } catch { /* ignore */ }
  }, [lines])
  useEffect(() => {
    try { localStorage.setItem(DKEY, JSON.stringify(delivery)) } catch { /* ignore */ }
  }, [delivery])

  const value = useMemo<CartCtx>(
    () => ({
      lines, promo, promoObj, delivery,
      setDelivery: (d) => setDeliveryState((cur) => { const n = { ...cur, ...d }; if (d.country && d.country !== cur.country && d.region === undefined) n.region = ''; return n }),
      count: lines.reduce((n, l) => n + l.qty, 0),
      setQty: (key, qty) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, qty: Math.max(1, qty) } : l))),
      remove: (key) => setLines((ls) => ls.filter((l) => l.key !== key)),
      add: (id, opts = {}) => {
        trackEvent('add_to_cart', id)
        setLines((ls) => {
          const key = [id, opts.shade ?? '', opts.size ?? ''].join('|')
          const qty = opts.qty ?? 1
          return ls.some((l) => l.key === key)
            ? ls.map((l) => (l.key === key ? { ...l, qty: l.qty + qty } : l))
            : [...ls, { key, id, qty, shade: opts.shade, size: opts.size }]
        })
      },
      clear: () => { setLines([]); setPromoObj(null) },
      applyPromo: async (code, subtotal) => {
        const r = await api<{ ok: boolean; reason: string | null; promo: Promo | null }>('POST', '/api/promo/check', { code, subtotal })
        setPromoObj(r.ok ? r.promo : null)
        return { ok: r.ok, reason: r.reason }
      },
      removePromo: () => setPromoObj(null),
    }),
    [lines, promo, promoObj, delivery],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** Panier détaillé : prix, promo, livraison et TVA sont recalculés depuis la base (règles du back-office). */
export function useCart() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCart doit être utilisé dans <CartProvider>')
  const db = useDb()
  const detailed = c.lines.flatMap((l) => {
    const product = db.products.find((p) => p.id === l.id && p.active)
    return product ? [{ ...l, product, price: lineUnitPrice(product, l.size) }] : []
  })
  const subtotal = money(detailed.reduce((s, l) => s + l.price * l.qty, 0))
  const pr = c.promoObj ? evalPromo([c.promoObj], c.promoObj.code, subtotal) : null
  const discount = pr?.ok ? pr.discount : 0
  const after = subtotal - discount
  const ship = shippingForRegion(db, c.delivery.country, c.delivery.region, c.delivery.type, after)
  const empty = detailed.length === 0
  const shipping = empty ? 0 : ship.fee
  const total = money(after + shipping)
  return {
    ...c, detailed, subtotal, discount, shipping, total, empty,
    freeShipping: empty || ship.free, threshold: ship.threshold || db.settings.freeShippingThreshold,
    tax: vatIncluded(total, db.settings.vatRate), daysMin: ship.daysMin, daysMax: ship.daysMax, shippingKnown: ship.known,
  }
}
