// Temps réel côté navigateur :
//  - Socket.io (serveur Node) : commandes / stocks / produits mis à jour en direct dans le back-office + visiteurs en ligne
//  - Mercure (hub SSE)       : notifications (cloche du back-office, statut de commande chez le client)
import { useSyncExternalStore } from 'react'
import { io, type Socket } from 'socket.io-client'
import { api } from './api'
import { liveOrder, liveProduct, liveStock } from './db/store'
import type { Order, Product } from './db/types'
import { initPush } from './push'

export interface Notice { id: number; kind: string; title: string; body: string; url?: string | null; at: string; read: boolean }

/* ---------- petit store de notifications ---------- */
let notices: Notice[] = []
let seq = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((l) => l())
const popups = new Set<(n: Notice) => void>()
export const onNotice = (cb: (n: Notice) => void) => { popups.add(cb); return () => popups.delete(cb) }
function pushNotice(n: Omit<Notice, 'id' | 'read'>) {
  const full: Notice = { ...n, id: ++seq, read: false }
  notices = [full, ...notices].slice(0, 40)
  emit()
  popups.forEach((p) => p(full))
}
export const useNotices = () => useSyncExternalStore((l) => { subs.add(l); return () => subs.delete(l) }, () => notices)
export const markAllRead = () => { notices = notices.map((n) => ({ ...n, read: true })); emit() }

let online = 0
const onlineSubs = new Set<() => void>()
export const useVisitorsOnline = () => useSyncExternalStore((l) => { onlineSubs.add(l); return () => onlineSubs.delete(l) }, () => online)

/* ---------- SSE Mercure (fetch + flux : le jeton est envoyé en en-tête Authorization) ---------- */
/* En développement « tout-en-un » (php -S sur le port 8000, sans proxy), Socket.io est joint directement sur le port 3001 ;
   derrière Vite (5174) ou un reverse proxy en production, on reste sur la même origine (/socket.io). */
const REALTIME_ORIGIN = (import.meta.env.VITE_REALTIME_ORIGIN as string | undefined) ?? '' // ex. https://api.mondomaine.com (Vercel + VPS)
const SOCKET_BASE = REALTIME_ORIGIN || (typeof location !== 'undefined' && location.port === '8000' ? `${location.protocol}//${location.hostname}:3001` : '')

function mercure(hub: string, topics: string[], token: string, onMessage: (data: string) => void): () => void {
  const ctrl = new AbortController()
  const base = hub.startsWith('/') && SOCKET_BASE ? (REALTIME_ORIGIN ? REALTIME_ORIGIN + hub : `${location.protocol}//${location.hostname}:3000${hub}`) : hub
  const url = `${base}?${topics.map((t) => `topic=${encodeURIComponent(t)}`).join('&')}&authorization=${encodeURIComponent(token)}`
  void (async () => {
    let wait = 1000
    while (!ctrl.signal.aborted) {
      try {
        const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'text/event-stream' } })
        if (!res.ok || !res.body) throw new Error('mercure ' + res.status)
        wait = 1000
        const reader = res.body.getReader()
        const dec = new TextDecoder()
        let buf = ''
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          buf += dec.decode(value, { stream: true })
          let i
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i)
            buf = buf.slice(i + 2)
            const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n')
            if (data) onMessage(data)
          }
        }
      } catch { /* hub arrêté ou réseau coupé : on réessaie */ }
      if (ctrl.signal.aborted) break
      await new Promise((r) => setTimeout(r, wait))
      wait = Math.min(wait * 2, 15000)
    }
  })()
  return () => ctrl.abort()
}

const parseNotice = (raw: string) => {
  try {
    const d = JSON.parse(raw)
    pushNotice({ kind: d.kind ?? 'info', title: d.title ?? '', body: d.body ?? '', url: d.url, at: d.at ?? new Date().toISOString() })
  } catch { /* message illisible */ }
}


/* Le serveur indique s'il propose le temps réel (REALTIME_ENABLED) : sinon on n'ouvre ni Socket.io ni Mercure (pas de requêtes inutiles). */
let realtimeOn: Promise<boolean> | null = null
const isRealtimeOn = () => (realtimeOn ??= api<{ enabled: boolean }>('GET', '/api/realtime/status').then((r) => r.enabled).catch(() => true))

/* ---------- Back-office ---------- */
let stopStaff: (() => void) | null = null
export async function startStaffRealtime() {
  stopStaff?.()
  if (!(await isRealtimeOn())) return
  const cfg = await api<{ socketToken: string; mercureToken: string; topics: string[]; hub: string; pushAppId: string | null; externalId: string }>('GET', '/api/admin/realtime')
  const socket: Socket = io(SOCKET_BASE + '/staff', { path: '/socket.io', auth: { token: cfg.socketToken }, transports: ['websocket', 'polling'], reconnectionDelayMax: 10000 })
  socket.on('order:created', (d: { order: Order }) => liveOrder(d.order))
  socket.on('order:updated', (d: { order: Order }) => liveOrder(d.order))
  socket.on('stock:changed', (d: { rows: { id: number; stock: number; sold?: number }[] }) => liveStock(d.rows))
  socket.on('product:changed', (d: { product: Product }) => liveProduct(d.product))
  socket.on('visitors:online', (d: { online: number }) => { online = d.online; onlineSubs.forEach((l) => l()) })
  const stopMercure = mercure(cfg.hub, cfg.topics, cfg.mercureToken, parseNotice)
  if (cfg.pushAppId) void initPush(cfg.pushAppId, cfg.externalId)
  stopStaff = () => { socket.disconnect(); stopMercure(); stopStaff = null; online = 0; notices = []; emit(); onlineSubs.forEach((l) => l()) }
}
export const stopStaffRealtime = () => stopStaff?.()

/* ---------- Boutique : visiteurs en ligne (anonyme) ---------- */
let presence: Socket | null = null
let presenceStarting = false
export function startPresence() {
  if (presence || presenceStarting) return
  presenceStarting = true
  void isRealtimeOn().then((on) => { if (on) presence = io(SOCKET_BASE + '/public', { path: '/socket.io', transports: ['websocket', 'polling'], reconnectionDelayMax: 15000 }) })
}

/* ---------- Client connecté : statut de ses commandes ---------- */
let stopCustomer: (() => void) | null = null
export async function startCustomerRealtime() {
  stopCustomer?.()
  if (!(await isRealtimeOn())) return
  try {
    const cfg = await api<{ mercureToken: string; topics: string[]; hub: string; pushAppId: string | null; externalId: string }>('GET', '/api/me/realtime')
    stopCustomer = mercure(cfg.hub, cfg.topics, cfg.mercureToken, parseNotice)
    if (cfg.pushAppId) void initPush(cfg.pushAppId, cfg.externalId)
  } catch { /* pas connecté */ }
}
export const stopCustomerRealtime = () => { stopCustomer?.(); stopCustomer = null }
