// Client HTTP de l'API Symfony : cookie de session (HttpOnly) + jeton CSRF sur chaque requête qui modifie des données.
export class ApiError extends Error {
  status: number
  errors: Record<string, string>
  constructor(status: number, message: string, errors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

let csrf: string | null = null
let csrfPending: Promise<string> | null = null

async function csrfToken(force = false): Promise<string> {
  if (csrf && !force) return csrf
  csrfPending ??= fetch('/api/csrf', { credentials: 'same-origin' })
    .then((r) => r.json())
    .then((d: { token: string }) => (csrf = d.token))
    .finally(() => { csrfPending = null })
  return csrfPending
}

async function parse(res: Response) {
  if (res.status === 204) return null
  try { return await res.json() } catch { return null }
}

export async function api<T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, retry = true): Promise<T> {
  const headers: Record<string, string> = {}
  const init: RequestInit = { method, credentials: 'same-origin', headers }
  if (body instanceof FormData) init.body = body
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body) }
  if (method !== 'GET') headers['X-CSRF-Token'] = await csrfToken()
  const res = await fetch(path, init)
  const data = await parse(res)
  if (res.status === 419 && retry) { await csrfToken(true); return api<T>(method, path, body, false) }
  if (!res.ok) {
    const e = new ApiError(res.status, (data as { error?: string })?.error ?? `Erreur ${res.status}`, (data as { errors?: Record<string, string> })?.errors ?? {})
    window.dispatchEvent(new CustomEvent('baia:api-error', { detail: e }))
    throw e
  }
  return data as T
}

/** Envoi « best effort » (suivi de trafic) : n'affiche jamais d'erreur. */
export function beacon(path: string, body: unknown) {
  void (async () => {
    try {
      await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': await csrfToken() }, body: JSON.stringify(body), keepalive: true })
    } catch { /* ignore */ }
  })()
}
