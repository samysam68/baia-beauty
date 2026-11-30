import { useSyncExternalStore } from 'react'
import { api, ApiError } from '../api'
import type { CollKey, Country, DbState, Order, OrderStatus, Product, Subscriber } from './types'

/*
 * Magasin de données du frontend. Source de vérité = base MySQL via l'API Symfony :
 *  - loadPublic() : catalogue de la boutique (contenu actif uniquement)
 *  - loadAdmin()  : données du back-office (selon le rôle de l'utilisateur connecté)
 * Chaque modification passe par l'API (validation + droits côté serveur), puis le store est mis à jour avec la réponse.
 */
export const EMPTY_SETTINGS: DbState['settings'] = {
  shopName: 'BAIA', currency: 'DZD', vatRate: 19, freeShippingThreshold: 15000, defaultShippingFee: 600, lowStockThreshold: 5, eurRate: 177.6, welcomePromo: 'BAIA10',
  defaultLang: 'fr', orderPrefix: 'BA-', contactEmail: '', contactPhone: '', address: '', legalName: '', taxId: '', tradeRegister: '', smsProvider: '',
  instagram: 'https://www.instagram.com/', tiktok: 'https://www.tiktok.com/', facebook: 'https://www.facebook.com/', docFooter: '', maintenance: false,
  smsOnOrder: true, smsOnStatus: true, otpCheckout: false, siteUrl: '', seoTitle: '', seoDescription: '',
}

const EMPTY: DbState = {
  version: 3, settings: EMPTY_SETTINGS, products: [], brands: [], categories: [], subcategories: [], samples: [], heroSlides: [], posts: [], social: [], brandNews: [], orders: [],
  promos: [], shipping: [], shippingRates: [], pages: [], faqs: [], team: [], messages: [], subscribers: [], campaigns: [], adminUsers: [], activity: [],
}

let state: DbState = EMPTY
let publicReady = false
let adminReady = false
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l) }
function commit(next: DbState) { state = next; listeners.forEach((l) => l()) }
function flags() { return `${publicReady}|${adminReady}` }
let flagCache = flags()
const flagSubscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l) }
function bump() { flagCache = flags(); listeners.forEach((l) => l()) }

export const getDb = () => state
export const useDb = () => useSyncExternalStore(subscribe, () => state)
/** true quand le catalogue public est chargé (et, côté admin, quand le back-office l'est aussi). */
export const useReady = () => { const f = useSyncExternalStore(flagSubscribe, () => flagCache); return { publicReady: f.startsWith('true'), adminReady: f.endsWith('true') } }

export async function loadPublic() {
  const d = await api<Partial<DbState>>('GET', '/api/catalog')
  state = { ...state, ...d, settings: { ...state.settings, ...(d.settings ?? {}) } }
  publicReady = true
  bump()
}

export async function loadAdmin() {
  const d = await api<Partial<DbState> & { me?: unknown }>('GET', '/api/admin/bootstrap')
  delete d.me
  state = { ...state, ...d, settings: { ...state.settings, ...(d.settings ?? {}) } }
  adminReady = true
  bump()
}

export function clearAdmin() {
  adminReady = false
  state = { ...state, seoConfig: null, orders: [], promos: [], subscribers: [], campaigns: [], adminUsers: [], activity: [] }
  bump()
}

type Item = { id: number } & Record<string, unknown>
const list = (k: CollKey) => state[k] as unknown as Item[]
const setList = (k: CollKey, items: Item[]) => commit({ ...state, [k]: items })
const applyStock = (rows: { id: number; stock: number; sold: number }[]) => {
  if (!rows?.length) return state.products
  const m = new Map(rows.map((r) => [r.id, r]))
  return state.products.map((p) => (m.has(p.id) ? { ...p, stock: m.get(p.id)!.stock, sold: m.get(p.id)!.sold } : p))
}

/** Création (sans id) ou modification (avec id) d'un élément — validé et enregistré par le serveur. */
export async function upsert(k: CollKey, item: Partial<Item> & Record<string, unknown>, _name?: string): Promise<number> {
  void _name
  const existing = item.id != null ? list(k).find((x) => x.id === item.id) : undefined
  if (item.id != null && !existing) throw new ApiError(404, 'Élément introuvable')
  // Mise à jour partielle (ex. basculer « actif ») : on renvoie l'élément complet pour que la validation serveur passe.
  let base: Item | undefined = existing
  if (k === 'products' && existing && !('howTo' in item) && !Object.keys(item).every((x) => x === 'id' || x === 'stock')) {
    base = (await api<{ product: Item }>('GET', `/api/admin/products/${existing.id}`)).product
  }
  const payload = base ? { ...base, ...item } : item
  if (k === 'products' && existing && Object.keys(item).every((x) => x === 'id' || x === 'stock')) {
    const r = await api<{ entity: Product }>('PATCH', `/api/admin/products/${existing.id}/stock`, { stock: item.stock })
    setList(k, list(k).map((x) => (x.id === existing.id ? (r.entity as unknown as Item) : x)))
    return existing.id
  }
  const r = existing
    ? await api<{ entity: Item }>('PUT', `/api/admin/c/${k}/${existing.id}`, payload)
    : await api<{ entity: Item }>('POST', `/api/admin/c/${k}`, payload)
  const e = r.entity
  setList(k, existing ? list(k).map((x) => (x.id === e.id ? e : x)) : [...list(k), e])
  if (k === 'brands') { const b = await api<{ items: Item[] }>('GET', '/api/admin/c/brands'); setList('brands', b.items) } // « marque du mois » : une seule à la fois
  return e.id
}

export async function remove(k: CollKey, id: number, _name?: string) {
  void _name
  await api('DELETE', `/api/admin/c/${k}/${id}`)
  setList(k, list(k).filter((x) => x.id !== id))
}

export async function refreshColl(k: CollKey) {
  const r = await api<{ items: Item[] }>('GET', `/api/admin/c/${k}`)
  setList(k, r.items)
}

export async function saveHome(h: import('./types').HomeContent) {
  const r = await api<{ home: import('./types').HomeContent }>('PUT', '/api/admin/home', h)
  commit({ ...state, home: r.home })
}

export async function saveSeoConfig(cfg: import('./types').SeoConfig) {
  const r = await api<{ seoConfig: import('./types').SeoConfig }>('PUT', '/api/admin/seo', cfg)
  commit({ ...state, seoConfig: r.seoConfig, seo: { siteName: r.seoConfig.siteName, tagline: r.seoConfig.tagline, home: r.seoConfig.home, keywords: r.seoConfig.keywords, templates: r.seoConfig.templates, social: r.seoConfig.social, index: r.seoConfig.robots.index } })
}

export async function updateSettings(patch: Partial<DbState['settings']>) {
  const rateChanged = patch.eurRate !== undefined && patch.eurRate !== state.settings.eurRate
  const r = await api<{ settings: DbState['settings'] }>('PUT', '/api/admin/settings', patch)
  commit({ ...state, settings: r.settings })
  if (rateChanged) await loadAdmin() // les prix en dinars des produits importés viennent d'être recalculés
}

/** Mises à jour poussées en direct par Socket.io (le serveur a déjà validé et enregistré). */
export function liveOrder(o: Order) { if (adminReady) putOrder(o) }
export function liveStock(rows: { id: number; stock: number; sold?: number }[]) {
  const m = new Map(rows.map((r) => [r.id, r]))
  commit({ ...state, products: state.products.map((p) => (m.has(p.id) ? { ...p, stock: m.get(p.id)!.stock, sold: m.get(p.id)!.sold ?? p.sold } : p)) })
}
export function liveProduct(p: Product) {
  commit({ ...state, products: state.products.some((x) => x.id === p.id) ? state.products.map((x) => (x.id === p.id ? p : x)) : [...state.products, p] })
}

const putOrder = (o: Order) => commit({ ...state, orders: state.orders.some((x) => x.id === o.id) ? state.orders.map((x) => (x.id === o.id ? o : x)) : [o, ...state.orders] })

export async function setOrderStatus(id: number, status: OrderStatus, note?: string) {
  const r = await api<{ order: Order; stock: { id: number; stock: number; sold: number }[] }>('POST', `/api/admin/orders/${id}/status`, { status, note })
  commit({ ...state, products: applyStock(r.stock) })
  putOrder(r.order)
}

export async function setOrderPaid(id: number, paid: boolean) {
  putOrder((await api<{ order: Order }>('POST', `/api/admin/orders/${id}/paid`, { paid })).order)
}

export async function updateOrder(id: number, patch: Partial<Pick<Order, 'customer' | 'phone' | 'email' | 'address' | 'region' | 'country' | 'notes'>>) {
  putOrder((await api<{ order: Order }>('PATCH', `/api/admin/orders/${id}`, patch)).order)
}

export async function deleteOrder(id: number) {
  await api('DELETE', `/api/admin/orders/${id}`)
  commit({ ...state, orders: state.orders.filter((o) => o.id !== id) })
}

export interface PlaceOrderInput {
  customer: string; phone: string; email?: string; country: Country; region: string; deliveryType?: 'home' | 'desk'; address: string; notes?: string
  lines: { productId: number; qty: number; shade?: string; size?: string }[]
  promo?: string; sampleId?: number; sessionKey?: string; subscribe?: boolean; otpToken?: string
}

/** Commande : prix, promo, livraison, TVA et stock sont (re)calculés par le serveur. */
export async function placeOrder(input: PlaceOrderInput, asAdmin = false): Promise<Order> {
  const r = await api<{ order: Order; stock: { id: number; stock: number; sold: number }[] }>('POST', asAdmin ? '/api/admin/orders' : '/api/orders', input)
  commit({ ...state, products: applyStock(r.stock) })
  if (asAdmin) putOrder(r.order)
  return r.order
}

export async function createCampaign(c: { subject: string; body: string; lang: string; source: string }) {
  const r = await api<{ campaign: DbState['campaigns'][number] }>('POST', '/api/admin/campaigns', c)
  commit({ ...state, campaigns: [r.campaign, ...state.campaigns] })
}

/** Inscription newsletter depuis la boutique (le serveur envoie le code de bienvenue par e-mail si le SMTP est actif). */
export async function subscribe_(email: string, source: Subscriber['source'], lang: Subscriber['lang']): Promise<{ ok: boolean; emailSent: boolean; code?: string; error?: string }> {
  try { const r = await api<{ emailSent: boolean; code?: string }>('POST', '/api/newsletter', { email, source, lang }); return { ok: true, emailSent: !!r.emailSent, code: r.code } } catch (e) { return { ok: false, emailSent: false, error: e instanceof ApiError ? (e.errors.email ?? e.message) : 'Erreur réseau' } }
}

export async function sendContact(d: { name: string; email: string; phone?: string; subject: string; message: string; website?: string }) {
  await api('POST', '/api/contact', d)
}

export async function resetDb() {
  await api('POST', '/api/admin/reset-demo')
}

export const getProduct = (id: number): Product | undefined => state.products.find((p) => p.id === id)
export const setActor = (_name: string) => { void _name }
