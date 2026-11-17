import { useState } from 'react'
import QRCode from 'qrcode'
import { api, ApiError } from '../../api'
import type { AdminUser } from '../../db/types'
import { ROLE_LABEL, useAuth } from '../auth'
import { fmtDateTime } from '../csv'
import { Badge, Field, PageHead, useToast } from '../ui'

function TwoFactor() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null)
  const [code, setCode] = useState('')
  const [codes, setCodes] = useState<string[] | null>(null)
  const [dis, setDis] = useState({ open: false, password: '', code: '' })
  const [err, setErr] = useState<Record<string, string>>({})
  const start = async () => {
    setErr({})
    const r = await api<{ secret: string; uri: string }>('POST', '/api/admin/2fa/setup')
    setSetup({ ...r, qr: await QRCode.toDataURL(r.uri, { margin: 1, width: 360 }) })
  }
  const enable = async () => {
    try {
      const r = await api<{ recoveryCodes: string[]; user: AdminUser }>('POST', '/api/admin/2fa/enable', { code })
      setCodes(r.recoveryCodes); setUser({ ...user!, ...r.user }); setSetup(null); setCode(''); toast('Double authentification activée')
    } catch (e) { if (e instanceof ApiError) setErr(e.errors) }
  }
  const disable = async () => {
    try {
      const r = await api<{ user: AdminUser }>('POST', '/api/admin/2fa/disable', { password: dis.password, code: dis.code })
      setUser({ ...user!, ...r.user }); setDis({ open: false, password: '', code: '' }); setErr({}); toast('Double authentification désactivée')
    } catch (e) { if (e instanceof ApiError) setErr(e.errors) }
  }
  return (
    <section className="card">
      <div className="row-between"><h2>Double authentification (2FA)</h2>{user!.twoFactor ? <Badge tone="green">Activée</Badge> : <Badge tone="red">Désactivée</Badge>}</div>
      {codes && (
        <>
          <p><strong>Conservez ces codes de secours</strong> dans un endroit sûr : chacun ne sert qu’une fois si vous perdez votre téléphone. Ils ne seront plus affichés.</p>
          <div className="twofa-codes">{codes.map((c) => <span key={c}>{c}</span>)}</div>
          <button className="abtn" onClick={() => void navigator.clipboard?.writeText(codes.join('\n')).then(() => toast('Codes copiés'))}>Copier</button>{' '}
          <button className="abtn abtn--primary" onClick={() => setCodes(null)}>J’ai sauvegardé mes codes</button>
        </>
      )}
      {!codes && !user!.twoFactor && !setup && (
        <>
          <p className="muted">Ajoute un second verrou à votre connexion : en plus du mot de passe, un code à 6 chiffres généré par une application (Google Authenticator, Microsoft Authenticator, Authy…).</p>
          <button className="abtn abtn--primary" onClick={() => void start()}>Activer la 2FA</button>
        </>
      )}
      {setup && (
        <>
          <p>1. Scannez ce QR code avec votre application d’authentification (ou saisissez la clé manuellement).</p>
          <img className="twofa-qr" src={setup.qr} alt="QR code 2FA" />
          <p className="muted small">Clé : <code>{setup.secret}</code></p>
          <p>2. Saisissez le code à 6 chiffres affiché dans l’application.</p>
          <Field label="Code de vérification" error={err.code}><input className="ainput" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={7} placeholder="123456" autoComplete="one-time-code" /></Field>
          <button className="abtn abtn--primary" onClick={enable} disabled={code.replace(/\s/g, '').length !== 6}>Confirmer et activer</button>{' '}
          <button className="abtn" onClick={() => setSetup(null)}>Annuler</button>
        </>
      )}
      {!codes && user!.twoFactor && (
        <>
          <p className="muted">Votre connexion demande un code à 6 chiffres. Codes de secours restants : <strong>{user!.recoveryLeft ?? 0}</strong>.</p>
          {!dis.open ? <button className="abtn" onClick={() => setDis({ ...dis, open: true })}>Désactiver la 2FA…</button> : (
            <div className="form-grid">
              <Field label="Mot de passe" error={err.password}><input className="ainput" type="password" value={dis.password} onChange={(e) => setDis({ ...dis, password: e.target.value })} autoComplete="current-password" /></Field>
              <Field label="Code 2FA ou code de secours" error={err.code}><input className="ainput" value={dis.code} onChange={(e) => setDis({ ...dis, code: e.target.value })} autoComplete="one-time-code" /></Field>
              <div className="span-2"><button className="abtn abtn--primary" onClick={disable}>Confirmer la désactivation</button>{' '}<button className="abtn" onClick={() => setDis({ open: false, password: '', code: '' })}>Annuler</button></div>
            </div>
          )}
        </>
      )}
    </section>
  )
}

export default function ProfilePage() {
  const { user, setUser } = useAuth()
  const toast = useToast()
  const [p, setP] = useState({ name: user!.name, email: user!.email, phone: user!.phone ?? '' })
  const [pw, setPw] = useState({ cur: '', next: '', again: '' })
  const [err, setErr] = useState<Record<string, string>>({})
  const [perr, setPerr] = useState<Record<string, string>>({})

  const saveProfile = async () => {
    setErr({})
    try {
      const r = await api<{ user: AdminUser }>('PUT', '/api/admin/profile', p)
      setUser(r.user)
      toast('Profil mis à jour')
    } catch (e) { if (e instanceof ApiError) setErr(e.errors) }
  }

  const savePw = async () => {
    setPerr({})
    if (pw.next !== pw.again) { setPerr({ again: 'Les mots de passe ne correspondent pas' }); return }
    try {
      await api('PUT', '/api/admin/password', { current: pw.cur, next: pw.next })
      setPw({ cur: '', next: '', again: '' }); toast('Mot de passe modifié')
    } catch (e) { if (e instanceof ApiError) setPerr({ cur: e.errors.current ?? '', next: e.errors.next ?? '' }) }
  }

  return (
    <>
      <PageHead title="Mon profil" sub={`${ROLE_LABEL[user!.role]} · dernière connexion : ${user!.lastLoginAt ? fmtDateTime(user!.lastLoginAt) : '—'}`} />
      <div className="grid-2">
        <section className="card">
          <div className="row-between"><h2>Informations personnelles</h2><Badge tone="pink">{ROLE_LABEL[user!.role]}</Badge></div>
          <div className="form-grid">
            <Field label="Nom complet" error={err.name} className="span-2"><input className="ainput" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} maxLength={150} /></Field>
            <Field label="E-mail" error={err.email}><input className="ainput" type="email" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} /></Field>
            <Field label="Téléphone" error={err.phone}><input className="ainput" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} maxLength={20} /></Field>
          </div>
          <button className="abtn abtn--primary" onClick={saveProfile}>Enregistrer</button>
        </section>
        <section className="card">
          <h2>Changer le mot de passe</h2>
          <div className="form-grid">
            <Field label="Mot de passe actuel" error={perr.cur} className="span-2"><input className="ainput" type="password" value={pw.cur} onChange={(e) => setPw({ ...pw, cur: e.target.value })} autoComplete="current-password" /></Field>
            <Field label="Nouveau mot de passe" error={perr.next} hint="12 caractères minimum : majuscule, minuscule, chiffre et symbole"><input className="ainput" type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></Field>
            <Field label="Confirmation" error={perr.again}><input className="ainput" type="password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} autoComplete="new-password" /></Field>
          </div>
          <button className="abtn abtn--primary" onClick={savePw}>Modifier le mot de passe</button>
        </section>
      </div>
      <TwoFactor />
    </>
  )
}
