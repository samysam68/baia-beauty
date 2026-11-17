import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../api'

/**
 * Compte CLIENT réel : session serveur (cookie HttpOnly), mots de passe hachés en base MySQL.
 * Favoris : enregistrés en base si le client est connecté, sinon gardés dans le navigateur.
 */
export interface User {
  id: number
  name: string
  email: string
  phone?: string | null
}

interface StoreCtx {
  wishlist: number[]
  toggleWish: (id: number) => void
  user: User | null
  authReady: boolean
  login: (email: string, password: string) => Promise<void>
  register: (input: { name: string; email: string; password: string; phone?: string; lang?: string }) => Promise<void>
  logout: () => Promise<void>
  setUser: (u: User) => void
}

const Ctx = createContext<StoreCtx | null>(null)

function readLocal(): number[] {
  try { return JSON.parse(localStorage.getItem('baia-wish') ?? '[]') } catch { return [] }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [wishlist, setWishlist] = useState<number[]>(readLocal)

  const loadWish = useCallback(async () => {
    try { setWishlist((await api<{ ids: number[] }>('GET', '/api/me/wishlist')).ids) } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    let alive = true
    api<{ user: User | null }>('GET', '/api/auth/me')
      .then((r) => { if (!alive) return; setUser(r.user); if (r.user) void loadWish() })
      .catch(() => undefined)
      .finally(() => alive && setAuthReady(true))
    return () => { alive = false }
  }, [loadWish])

  useEffect(() => {
    if (user) return
    try { localStorage.setItem('baia-wish', JSON.stringify(wishlist)) } catch { /* ignore */ }
  }, [wishlist, user])

  const value = useMemo<StoreCtx>(
    () => ({
      wishlist, user, authReady, setUser,
      toggleWish: (id) => {
        if (user) { api<{ ids: number[] }>('PUT', `/api/me/wishlist/${id}`).then((r) => setWishlist(r.ids)).catch(() => undefined) }
        else setWishlist((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]))
      },
      login: async (email, password) => {
        const guest = wishlist
        const r = await api<{ user: User }>('POST', '/api/auth/login', { email, password })
        setUser(r.user)
        for (const id of guest) await api('PUT', `/api/me/wishlist/${id}`).catch(() => undefined) // fusionne les favoris d'invité
        await loadWish()
      },
      register: async (input) => {
        const r = await api<{ user: User }>('POST', '/api/auth/register', input)
        setUser(r.user)
        await loadWish()
      },
      logout: async () => {
        await api('POST', '/api/auth/logout').catch(() => undefined)
        setUser(null)
        setWishlist(readLocal())
      },
    }),
    [wishlist, user, authReady, loadWish],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useStore doit être utilisé dans <StoreProvider>')
  return c
}
