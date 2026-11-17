// Statistiques du back-office : ventes + trafic (sessions, utilisateurs, vues) avec filtres.
// Le trafic est SIMULÉ de façon déterministe à partir des commandes ; côté Symfony il viendra des tables
// sessions / page_views / funnel_events (voir docs/baia.sql).
import { dayKey } from './dates'
import type { DbState, Order, Product } from './types'

export interface DayTraffic {
  date: string
  sessions: number
  users: number
  newUsers: number
  pageViews: number
  addToCart: number
  beginCheckout: number
  purchases: number
  countries: Record<string, number>
  devices: Record<string, number>
  views: Record<number, number>
}

/** Lignes de trafic renvoyées par l'API (sessions réelles en base) → table indexée par jour. */
export function buildTraffic(rows: Partial<DayTraffic>[]): Map<string, DayTraffic> {
  const m = new Map<string, DayTraffic>()
  for (const r of rows) {
    const countries = Array.isArray(r.countries) ? {} : (r.countries ?? {})
    const devices = Array.isArray(r.devices) ? {} : (r.devices ?? {})
    const views = Array.isArray(r.views) ? {} : (r.views ?? {})
    m.set(r.date!, {
      date: r.date!, sessions: r.sessions ?? 0, users: r.users ?? 0, newUsers: r.newUsers ?? 0, pageViews: r.pageViews ?? 0,
      addToCart: r.addToCart ?? 0, beginCheckout: r.beginCheckout ?? 0, purchases: r.purchases ?? 0, countries, devices, views,
    } as DayTraffic)
  }
  return m
}

export type Gran = 'day' | 'week' | 'month'
export interface Filters {
  from: string
  to: string
  gran: Gran
  cat: string
  brand: string
  country: string
  status: string // 'valid' | 'all' | statut précis
}

const parse = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (k: string, n: number) => { const d = parse(k); d.setDate(d.getDate() + n); return dayKey(d) }
const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5)
function weekStart(k: string) { const d = parse(k); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return dayKey(d) }
export const bucketKey = (k: string, g: Gran) => (g === 'day' ? k : g === 'week' ? weekStart(k) : k.slice(0, 7))

export function bucketLabel(k: string, g: Gran) {
  if (g === 'month') { const [y, m] = k.split('-'); return `${['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'][+m - 1]} ${y.slice(2)}` }
  const d = parse(k)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

function bucketList(from: string, to: string, g: Gran) {
  const out: string[] = []
  for (let k = from; k <= to; k = addDays(k, 1)) { const b = bucketKey(k, g); if (out[out.length - 1] !== b) out.push(b) }
  return out
}

export interface Kpis {
  revenue: number; orders: number; units: number; avgBasket: number
  sessions: number; users: number; newUsers: number; pageViews: number
  ordersPerSession: number; conversion: number
}

function orderMatches(o: Order, f: Filters, st: DbState, prodMap: Map<number, Product>) {
  if (f.country !== 'all' && o.country !== f.country) return null
  if (f.status === 'valid' ? o.status === 'cancelled' || o.status === 'returned' : f.status !== 'all' && o.status !== f.status) return null
  const hasProductFilter = f.cat !== 'all' || f.brand !== 'all'
  if (!hasProductFilter) return { items: o.items, revenue: o.total }
  const items = o.items.filter((i) => {
    const p = i.productId != null ? prodMap.get(i.productId) : undefined
    return p && (f.cat === 'all' || p.cat === f.cat) && (f.brand === 'all' || String(p.brandId) === f.brand)
  })
  if (!items.length) return null
  void st
  return { items, revenue: items.reduce((s, i) => s + i.unitPrice * i.qty, 0) }
}

function compute(st: DbState, f: Filters, traffic: Map<string, DayTraffic>, prodMap: Map<number, Product>) {
  const orders = st.orders.filter((o) => { const k = dayKey(new Date(o.date)); return k >= f.from && k <= f.to })
  const buckets = bucketList(f.from, f.to, f.gran)
  const series = new Map(buckets.map((b) => [b, { key: b, label: bucketLabel(b, f.gran), revenue: 0, orders: 0, units: 0, sessions: 0, users: 0 }]))
  const kpi: Kpis = { revenue: 0, orders: 0, units: 0, avgBasket: 0, sessions: 0, users: 0, newUsers: 0, pageViews: 0, ordersPerSession: 0, conversion: 0 }
  const sold = new Map<number, { name: string; qty: number; revenue: number }>()
  const byCat = new Map<string, number>()
  const byStatus = new Map<string, number>()
  const byRegion = new Map<string, { orders: number; revenue: number }>()

  for (const o of orders) {
    const m = orderMatches(o, { ...f, status: 'all' }, st, prodMap)
    if (m) byStatus.set(o.status, (byStatus.get(o.status) ?? 0) + 1)
    const mm = orderMatches(o, f, st, prodMap)
    if (!mm) continue
    const b = series.get(bucketKey(dayKey(new Date(o.date)), f.gran))!
    const units = mm.items.reduce((s, i) => s + i.qty, 0)
    b.revenue += mm.revenue; b.orders += 1; b.units += units
    kpi.revenue += mm.revenue; kpi.orders += 1; kpi.units += units
    for (const i of mm.items) {
      const cur = sold.get(i.productId ?? -1) ?? { name: i.name, qty: 0, revenue: 0 }
      cur.qty += i.qty; cur.revenue += i.unitPrice * i.qty; sold.set(i.productId ?? -1, cur)
      const p = i.productId != null ? prodMap.get(i.productId) : undefined
      const cat = p ? st.categories.find((c) => c.key === p.cat)?.name.fr ?? p.cat : 'Autre'
      byCat.set(cat, (byCat.get(cat) ?? 0) + i.unitPrice * i.qty)
    }
    const rg = byRegion.get(o.region) ?? { orders: 0, revenue: 0 }
    rg.orders += 1; rg.revenue += mm.revenue; byRegion.set(o.region, rg)
  }

  const countries: Record<string, number> = {}
  const devices: Record<string, number> = {}
  const views = new Map<number, number>()
  const funnel = { sessions: 0, productViews: 0, addToCart: 0, beginCheckout: 0, purchases: 0 }
  for (let k = f.from; k <= f.to; k = addDays(k, 1)) {
    const t = traffic.get(k)
    if (!t) continue
    const share = f.country === 'all' ? 1 : (t.countries[f.country] ?? 0) / Math.max(1, t.sessions)
    const s = Math.round(t.sessions * share)
    const b = series.get(bucketKey(k, f.gran))
    if (b) { b.sessions += s; b.users += Math.round(t.users * share) }
    kpi.sessions += s; kpi.users += Math.round(t.users * share); kpi.newUsers += Math.round(t.newUsers * share); kpi.pageViews += Math.round(t.pageViews * share)
    for (const [c, n] of Object.entries(t.countries)) countries[c] = (countries[c] ?? 0) + n
    for (const [c, n] of Object.entries(t.devices)) devices[c] = (devices[c] ?? 0) + Math.round(n * share)
    for (const [id, n] of Object.entries(t.views)) {
      const p = prodMap.get(+id)
      if (p && (f.cat === 'all' || p.cat === f.cat) && (f.brand === 'all' || String(p.brandId) === f.brand)) views.set(+id, (views.get(+id) ?? 0) + Math.round(n * share))
    }
    funnel.sessions += s
    funnel.productViews += Math.round(t.pageViews * 0.46 * share)
    funnel.addToCart += Math.round(t.addToCart * share); funnel.beginCheckout += Math.round(t.beginCheckout * share)
  }
  funnel.purchases = kpi.orders
  kpi.avgBasket = kpi.orders ? kpi.revenue / kpi.orders : 0
  kpi.ordersPerSession = kpi.sessions ? kpi.orders / kpi.sessions : 0
  kpi.conversion = kpi.ordersPerSession * 100

  return {
    kpi, funnel, countries, devices, series: [...series.values()],
    topSold: [...sold.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.qty - a.qty),
    topViewed: [...views.entries()].map(([id, n]) => ({ id, name: prodMap.get(id)?.name ?? '', views: n })).sort((a, b) => b.views - a.views),
    byCat: [...byCat.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    byStatus: [...byStatus.entries()].map(([name, value]) => ({ name, value })),
    byRegion: [...byRegion.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.revenue - a.revenue),
  }
}

export function computeStats(st: DbState, f: Filters, traffic: Map<string, DayTraffic>) {
  const prodMap = new Map(st.products.map((p) => [p.id, p]))
  const cur = compute(st, f, traffic, prodMap)
  const len = diffDays(f.from, f.to) + 1
  const prev = compute(st, { ...f, from: addDays(f.from, -len), to: addDays(f.from, -1) }, traffic, prodMap)
  return { cur, prev, days: len }
}
