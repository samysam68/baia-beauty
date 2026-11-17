// Suivi du trafic de la boutique : sessions, pages vues, produits consultés, entonnoir (ajout panier, début de commande).
import { beacon } from './api'

function key(store: Storage, name: string, prefix: string) {
  try {
    let v = store.getItem(name)
    if (!v) { v = prefix + crypto.randomUUID().replace(/-/g, ''); store.setItem(name, v) }
    return v
  } catch { return prefix + 'anonymous00000000' }
}

export const visitorKey = () => key(localStorage, 'baia-visitor', 'v')
export const sessionKey = () => key(sessionStorage, 'baia-session', 's')

let started = false
export function trackSession() {
  if (started) return
  started = true
  beacon('/api/track/session', { sessionKey: sessionKey(), visitorKey: visitorKey(), referrer: document.referrer })
}

export function trackView(url: string, productId?: number) {
  trackSession()
  beacon('/api/track/view', { sessionKey: sessionKey(), url, productId })
}

export function trackEvent(step: 'view_product' | 'add_to_cart' | 'view_cart' | 'begin_checkout' | 'submit_checkout', productId?: number) {
  trackSession()
  beacon('/api/track/event', { sessionKey: sessionKey(), step, productId })
}
