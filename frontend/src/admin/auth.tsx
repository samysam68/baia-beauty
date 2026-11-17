import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { api, ApiError } from '../api'
import { clearAdmin, loadAdmin, useReady } from '../db/store'
import { startStaffRealtime, stopStaffRealtime } from '../realtime'
import type { AdminUser, Role } from '../db/types'

/*
 * Authentification du back-office : session serveur Symfony (cookie HttpOnly), mots de passe bcrypt en base,
 * limitation anti brute-force. Les rôles sont vérifiés par le SERVEUR sur chaque route ; ce fichier ne sert
 * qu'à adapter l'affichage (menus masqués, pages refusées).
 */
export type Section =
  | 'dashboard' | 'orders' | 'products' | 'productsEdit' | 'catalog' | 'customers' | 'marketing'
  | 'shipping' | 'users' | 'settings' | 'activity' | 'seo' | 'mail'

const PERMS: Record<Role, Section[] | '*'> = {
  superadmin: '*',
  admin: ['dashboard', 'orders', 'products', 'productsEdit', 'catalog', 'customers', 'marketing', 'shipping', 'activity'],
  manager: ['dashboard', 'orders', 'products'], // commandes + stock
}
export const ROLE_LABEL: Record<Role, string> = { superadmin: 'Super administrateur', admin: 'Administrateur', manager: 'Gestionnaire' }

export type LoginResult = 'ok' | 'bad' | 'badcode' | 'locked' | 'inactive' | 'denied' | '2fa'
export const EXPIRED_KEY = 'baia-admin-expired'
interface AuthCtx {
  user: AdminUser | null
  checking: boolean
  login: (email: string, pw: string, code?: string) => Promise<LoginResult>
  logout: () => Promise<void>
  can: (s: Section) => boolean
  setUser: (u: AdminUser) => void
}
const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let alive = true
    api<{ user: AdminUser | null }>('GET', '/api/admin/auth/me')
      .then(async (r) => { if (!alive) return; setUser(r.user); if (r.user) { await loadAdmin(); void startStaffRealtime().catch(() => undefined) } })
      .catch(() => undefined)
      .finally(() => alive && setChecking(false))
    return () => { alive = false }
  }, [])

  // Session expirée / compte désactivé côté serveur → retour à la connexion
  useEffect(() => {
    const onErr = (e: Event) => {
      const err = (e as CustomEvent<ApiError>).detail
      if (err.status === 401 && user) {
        if (/expir|invalide/i.test(err.message)) { try { sessionStorage.setItem(EXPIRED_KEY, '1') } catch { /* ignore */ } }
        stopStaffRealtime(); clearAdmin(); setUser(null)
      }
    }
    window.addEventListener('baia:api-error', onErr)
    return () => window.removeEventListener('baia:api-error', onErr)
  }, [user])

  // Session de 2 h : déconnexion automatique à l'échéance (le serveur applique la même limite)
  useEffect(() => {
    if (!user?.expiresAt) return
    const ms = new Date(user.expiresAt).getTime() - Date.now()
    const out = () => { try { sessionStorage.setItem(EXPIRED_KEY, '1') } catch { /* ignore */ } stopStaffRealtime(); clearAdmin(); setUser(null) }
    if (ms <= 0) { out(); return }
    const t = setTimeout(out, Math.min(ms, 2147483000))
    return () => clearTimeout(t)
  }, [user?.expiresAt])

  const login = useCallback(async (email: string, pw: string, code?: string): Promise<LoginResult> => {
    try {
      const r = await api<{ user?: AdminUser; twoFactor?: boolean }>('POST', '/api/admin/auth/login', { email, password: pw, code })
      if (r.twoFactor || !r.user) return '2fa'
      await loadAdmin()
      setUser(r.user)
      try { sessionStorage.removeItem(EXPIRED_KEY) } catch { /* ignore */ }
      void startStaffRealtime().catch(() => undefined)
      return 'ok'
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 429) return 'locked'
        if (e.status === 403) return /adresse/i.test(e.message) ? 'denied' : 'inactive'
        return code ? 'badcode' : 'bad'
      }
      return 'bad'
    }
  }, [])

  const logout = useCallback(async () => {
    await api('POST', '/api/admin/auth/logout').catch(() => undefined)
    stopStaffRealtime()
    clearAdmin()
    setUser(null)
  }, [])

  const can = useCallback((s: Section) => !!user && (PERMS[user.role] === '*' || (PERMS[user.role] as Section[]).includes(s)), [user])
  const value = useMemo(() => ({ user, checking, login, logout, can, setUser }), [user, checking, login, logout, can])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth hors <AuthProvider>')
  return c
}

/** Toutes les routes admin (sauf /admin/login) passent par ce garde : accès uniquement après connexion. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, checking } = useAuth()
  const { adminReady } = useReady()
  const loc = useLocation()
  if (checking) return <p style={{ padding: 24 }}>Chargement…</p>
  if (!user) return <Navigate to="/admin/login" replace state={{ from: loc.pathname + loc.search }} />
  if (!adminReady) return <p style={{ padding: 24 }}>Chargement des données…</p>
  return children
}

export function RequireSection({ section, children }: { section: Section; children: ReactNode }) {
  const { can } = useAuth()
  if (!can(section)) {
    return (
      <div className="adm-denied">
        <h1>Accès refusé</h1>
        <p>Votre rôle ne permet pas d'accéder à cette section.</p>
      </div>
    )
  }
  return children
}
