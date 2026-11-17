import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '../api'
import ProductCard from '../components/ProductCard'
import { useDb } from '../db/store'
import type { Order } from '../db/types'
import { useMoney } from '../hooks/useMoney'
import { useStore } from '../hooks/useStore'
import { useSeo } from '../seo'
import './Account.css'

export default function Account() {
  const { user, authReady } = useStore()
  useSeo({ title: 'Mon compte BAIA', noindex: true })
  if (!authReady) return <div className="container empty"><p>…</p></div>
  return user ? <Dashboard /> : <AuthForm />
}

function AuthForm() {
  const { t, i18n } = useTranslation()
  const { login, register } = useStore()
  const [mode, setMode] = useState<'signIn' | 'register'>('signIn')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setErrors({})
    try {
      if (mode === 'signIn') await login(String(f.get('email')), String(f.get('password')))
      else await register({ name: String(f.get('name')), email: String(f.get('email')), password: String(f.get('password')), phone: String(f.get('phone') ?? ''), lang: (i18n.language || 'fr').slice(0, 2) })
    } catch (err) {
      if (err instanceof ApiError) setErrors(Object.keys(err.errors).length ? err.errors : { form: err.message })
      else setErrors({ form: 'Erreur réseau' })
    } finally { setBusy(false) }
  }

  return (
    <div className="container page auth">
      <div className="card auth__box">
        <h1>{t('account.title')}</h1>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={mode === 'signIn'} className={mode === 'signIn' ? 'is-on' : ''} onClick={() => { setMode('signIn'); setErrors({}) }}>{t('account.signIn')}</button>
          <button role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-on' : ''} onClick={() => { setMode('register'); setErrors({}) }}>{t('account.register')}</button>
        </div>
        <form onSubmit={onSubmit} className="auth__form" noValidate>
          {mode === 'register' && <label className="field"><span>{t('account.name')}</span><input name="name" required autoComplete="name" maxLength={150} />{errors.name && <span className="err" role="alert">{errors.name}</span>}</label>}
          <label className="field"><span>{t('account.email')}</span><input name="email" type="email" required autoComplete="email" maxLength={190} />{errors.email && <span className="err" role="alert">{errors.email}</span>}</label>
          {mode === 'register' && <label className="field"><span>{t('checkout.phone')}</span><input name="phone" type="tel" autoComplete="tel" maxLength={20} />{errors.phone && <span className="err" role="alert">{errors.phone}</span>}</label>}
          <label className="field"><span>{t('account.password')}</span><input name="password" type="password" required minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} />{errors.password && <span className="err" role="alert">{errors.password}</span>}</label>
          {errors.form && <p className="err" role="alert">{errors.form}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={busy}>{t(`account.${mode}`)}</button>
        </form>
        {mode === 'register' && <p className="auth__hint">{t('account.pwHint')}</p>}
      </div>
    </div>
  )
}

function Dashboard() {
  const { t } = useTranslation()
  const money = useMoney()
  const { user, logout, setUser, wishlist } = useStore()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') ?? 'orders') as 'orders' | 'wishlist' | 'profile'
  const db = useDb()
  const favs = db.products.filter((p) => wishlist.includes(p.id))
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [pErr, setPErr] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const [pw, setPw] = useState({ current: '', next: '' })
  const [pwErr, setPwErr] = useState<Record<string, string>>({})
  const [pwOk, setPwOk] = useState(false)

  useEffect(() => {
    let alive = true
    api<{ orders: Order[] }>('GET', '/api/me/orders').then((r) => alive && setOrders(r.orders)).catch(() => alive && setOrders([]))
    return () => { alive = false }
  }, [])

  const onSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setPErr({}); setSaved(false)
    try {
      const r = await api<{ user: typeof user }>('PUT', '/api/auth/profile', { name: f.get('name'), email: f.get('email'), phone: f.get('phone') })
      if (r.user) setUser(r.user)
      setSaved(true)
    } catch (err) { if (err instanceof ApiError) setPErr(err.errors) }
  }

  const onPw = async (e: FormEvent) => {
    e.preventDefault()
    setPwErr({}); setPwOk(false)
    try { await api('PUT', '/api/auth/password', pw); setPw({ current: '', next: '' }); setPwOk(true) } catch (err) { if (err instanceof ApiError) setPwErr(err.errors) }
  }

  return (
    <div className="container page">
      <div className="acc__head">
        <h1 className="page__title">{t('account.welcome', { name: user!.name })}</h1>
        <button className="btn chip" onClick={() => void logout()}>{t('account.logout')}</button>
      </div>

      <div className="tabs acc__tabs" role="tablist">
        {(['orders', 'wishlist', 'profile'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setParams({ tab: k })}>{t(`account.${k}`)}</button>
        ))}
      </div>

      {tab === 'orders' && (
        orders === null ? <p>…</p> : orders.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t('account.orderNo')}</th><th>{t('account.date')}</th><th>{t('account.status')}</th><th>{t('account.total')}</th><th></th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td><strong>{o.number}</strong></td><td>{o.date.slice(0, 10)}</td>
                    <td><span className={`status status--${o.status}`}>{t(`account.statuses.${o.status}`)}</span></td>
                    <td>{money(o.total)}</td>
                    <td><Link to={`/order/slip/${o.id}?t=${o.token}`} target="_blank" className="link-accent">PDF</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p>{t('account.noOrders')}</p>
      )}

      {tab === 'wishlist' && (favs.length ? <div className="grid4">{favs.map((p) => <ProductCard key={p.id} product={p} />)}</div> : (
        <div className="empty"><p>{t('account.noWish')}</p><Link to="/shop" className="btn btn-primary">{t('cart.continue')}</Link></div>
      ))}

      {tab === 'profile' && (
        <div className="acc__cols">
          <form className="card acc__profile" onSubmit={onSave}>
            <h2>{t('account.info')}</h2>
            <label className="field"><span>{t('account.name')}</span><input name="name" defaultValue={user!.name} required maxLength={150} />{pErr.name && <span className="err">{pErr.name}</span>}</label>
            <label className="field"><span>{t('account.email')}</span><input name="email" type="email" defaultValue={user!.email} required />{pErr.email && <span className="err">{pErr.email}</span>}</label>
            <label className="field"><span>{t('checkout.phone')}</span><input name="phone" defaultValue={user!.phone ?? ''} maxLength={20} />{pErr.phone && <span className="err">{pErr.phone}</span>}</label>
            <button className="btn btn-primary" type="submit">{t('common.save')}</button>
            {saved && <p role="status" className="free">{t('account.saved')}</p>}
          </form>
          <form className="card acc__profile" onSubmit={onPw}>
            <h2>{t('account.changePw')}</h2>
            <label className="field"><span>{t('account.currentPw')}</span><input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required />{pwErr.current && <span className="err">{pwErr.current}</span>}</label>
            <label className="field"><span>{t('account.newPw')}</span><input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" required />{pwErr.next && <span className="err">{pwErr.next}</span>}</label>
            <button className="btn btn-primary" type="submit">{t('account.changePw')}</button>
            {pwOk && <p role="status" className="free">{t('account.pwChanged')}</p>}
          </form>
        </div>
      )}
    </div>
  )
}
