import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { EXPIRED_KEY, useAuth } from '../auth'
import Logo from '../../components/Logo'

const MSG: Record<string, string> = {
  bad: 'E-mail ou mot de passe incorrect.',
  badcode: 'Code de vérification incorrect ou expiré.',
  locked: 'Trop de tentatives. Compte temporairement bloqué : réessayez dans 15 minutes.',
  inactive: 'Ce compte est désactivé.',
  denied: 'Accès au back-office non autorisé depuis cette adresse.',
}

export default function Login() {
  const { user, login } = useAuth()
  const nav = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/admin'
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<'creds' | 'code'>('creds')
  const [creds, setCreds] = useState({ email: '', password: '' })
  const [expired, setExpired] = useState(() => { try { return sessionStorage.getItem(EXPIRED_KEY) === '1' } catch { return false } })

  if (user) return <Navigate to={from.startsWith('/admin') ? from : '/admin'} replace />

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setError(null)
    const c = step === 'creds' ? { email: String(f.get('email')), password: String(f.get('password')) } : creds
    const r = await login(c.email, c.password, step === 'code' ? String(f.get('code')) : undefined)
    setBusy(false)
    if (r === 'ok') { setExpired(false); nav(from.startsWith('/admin') ? from : '/admin', { replace: true }); return }
    if (r === '2fa') { setCreds(c); setStep('code'); return }
    if (r === 'locked' || r === 'denied') setStep('creds')
    setError(MSG[r] ?? MSG.bad)
  }

  return (
    <div className="alogin">
      <form className="alogin__box" onSubmit={onSubmit} autoComplete="off">
        <p className="alogin__logo"><Logo height={56} tagline /> <small>Back-office</small></p>
        <h1>Connexion</h1>
        {expired && !error && <p className="alogin__err" role="status">Votre session de 2 h a expiré. Reconnectez-vous pour continuer.</p>}
        {step === 'creds' ? (
          <>
            <label className="afield"><span className="afield__label">E-mail</span><input className="ainput" name="email" type="email" required autoComplete="username" autoFocus /></label>
            <label className="afield"><span className="afield__label">Mot de passe</span><input className="ainput" name="password" type="password" required autoComplete="current-password" /></label>
          </>
        ) : (
          <>
            <p className="muted">Double authentification : saisissez le code à 6 chiffres de votre application d’authentification, ou un code de secours (XXXX-XXXX).</p>
            <label className="afield"><span className="afield__label">Code de vérification</span><input className="ainput" name="code" required inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={9} placeholder="123456" /></label>
          </>
        )}
        {error && <p className="alogin__err" role="alert">{error}</p>}
        <button className="abtn abtn--primary abtn--block" disabled={busy}>{busy ? 'Vérification…' : step === 'creds' ? 'Se connecter' : 'Valider'}</button>
        {step === 'code' && <button type="button" className="abtn abtn--ghost abtn--block" onClick={() => { setStep('creds'); setError(null) }}>← Changer de compte</button>}
        <Link to="/" className="alogin__back">← Retour au site</Link>
      </form>
    </div>
  )
}
