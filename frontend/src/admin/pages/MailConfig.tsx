import { useEffect, useState } from 'react'
import { api, ApiError } from '../../api'
import { fmtDateTime } from '../csv'
import { Badge, Field, PageHead, Toggle, useToast } from '../ui'

interface MailCfg { enabled: boolean; host: string; port: number; encryption: 'none' | 'tls' | 'ssl'; username: string; fromEmail: string; fromName: string; replyTo: string; contactTo: string; passwordSet: boolean }
interface Log { id: number; to: string; subject: string; type: string; status: 'sent' | 'failed'; error: string | null; date: string }

const PRESETS: [string, Partial<MailCfg>][] = [
  ['Gmail', { host: 'smtp.gmail.com', port: 587, encryption: 'tls' }],
  ['Outlook / Microsoft 365', { host: 'smtp.office365.com', port: 587, encryption: 'tls' }],
  ['OVH', { host: 'ssl0.ovh.net', port: 465, encryption: 'ssl' }],
  ['Brevo', { host: 'smtp-relay.brevo.com', port: 587, encryption: 'tls' }],
]

export default function MailPage() {
  const toast = useToast()
  const [c, setC] = useState<MailCfg | null>(null)
  const [saved, setSaved] = useState<MailCfg | null>(null)
  const [pw, setPw] = useState('')
  const [logs, setLogs] = useState<Log[]>([])
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [testTo, setTestTo] = useState('')
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => { api<{ mail: MailCfg; logs: Log[] }>('GET', '/api/admin/mail').then((r) => { setC(r.mail); setSaved(r.mail); setLogs(r.logs) }).catch(() => undefined) }, [])
  if (!c) return <p className="muted">Chargement…</p>
  const set = <K extends keyof MailCfg>(k: K, v: MailCfg[K]) => setC((x) => ({ ...x!, [k]: v }))
  const dirty = JSON.stringify(c) !== JSON.stringify(saved) || pw !== ''

  const save = async () => {
    setBusy(true)
    try {
      const r = await api<{ mail: MailCfg; logs: Log[] }>('PUT', '/api/admin/mail', { ...c, password: pw })
      setC(r.mail); setSaved(r.mail); setLogs(r.logs); setPw(''); setErr({}); toast('Configuration e-mail enregistrée')
    } catch (e) { if (e instanceof ApiError) { setErr(e.errors); toast('Corrigez les champs en erreur', 'err') } } finally { setBusy(false) }
  }
  const test = async () => {
    setBusy(true); setResult(null)
    try {
      const r = await api<{ sent: boolean; error: string | null; logs: Log[] }>('POST', '/api/admin/mail/test', { to: testTo })
      setLogs(r.logs)
      setResult(r.sent ? { ok: true, text: 'E-mail de test envoyé : vérifiez la boîte de réception (et les spams).' } : { ok: false, text: r.error ?? 'Échec de l’envoi' })
    } catch (e) { setResult({ ok: false, text: e instanceof ApiError ? e.message : 'Erreur' }) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHead title="E-mail (SMTP)" sub="Serveur d’envoi utilisé pour la newsletter (code de bienvenue), les campagnes de la mailing list et les messages du formulaire de contact (superadmin)"
        actions={<><button className="abtn" disabled={!dirty} onClick={() => { setC(saved); setPw('') }}>Annuler</button><button className="abtn abtn--primary" disabled={!dirty || busy} onClick={save}>Enregistrer</button></>} />
      <div className="grid-2 grid-2--wide">
        <div className="stack">
          <section className="card">
            <h2>Serveur SMTP</h2>
            <Toggle checked={c.enabled} onChange={(v) => set('enabled', v)} label="Activer l’envoi d’e-mails" />
            <p className="muted small" style={{ margin: '10px 0' }}>Réglages rapides : {PRESETS.map(([n, p]) => <button key={n} type="button" className="abtn abtn--ghost" onClick={() => setC((x) => ({ ...x!, ...p } as MailCfg))}>{n}</button>)}</p>
            <div className="form-grid">
              <Field label="Serveur (hôte)" error={err.host}><input className="ainput" value={c.host} onChange={(e) => set('host', e.target.value)} placeholder="smtp.exemple.com" /></Field>
              <Field label="Port" error={err.port}><input className="ainput" type="number" value={c.port} onChange={(e) => set('port', Number(e.target.value))} /></Field>
              <Field label="Chiffrement" error={err.encryption}>
                <select className="ainput" value={c.encryption} onChange={(e) => set('encryption', e.target.value as MailCfg['encryption'])}>
                  <option value="tls">STARTTLS (port 587)</option><option value="ssl">SSL / TLS (port 465)</option><option value="none">Aucun (port 25, déconseillé)</option>
                </select>
              </Field>
              <Field label="Identifiant (utilisateur)" error={err.username}><input className="ainput" value={c.username} onChange={(e) => set('username', e.target.value)} autoComplete="off" /></Field>
              <Field label="Mot de passe" error={err.password} hint={c.passwordSet ? 'Un mot de passe est enregistré (chiffré). Laissez vide pour le conserver.' : 'Pour Gmail : mot de passe d’application.'} className="span-2">
                <input className="ainput" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" placeholder={c.passwordSet ? '••••••••' : ''} />
              </Field>
            </div>
          </section>
          <section className="card">
            <h2>Expéditeur et destinataires</h2>
            <div className="form-grid">
              <Field label="Adresse d’expédition" error={err.fromEmail} hint="Doit être autorisée par votre fournisseur SMTP"><input className="ainput" type="email" value={c.fromEmail} onChange={(e) => set('fromEmail', e.target.value)} placeholder="contact@baia.dz" /></Field>
              <Field label="Nom affiché" error={err.fromName}><input className="ainput" value={c.fromName} onChange={(e) => set('fromName', e.target.value)} /></Field>
              <Field label="Répondre à (optionnel)" error={err.replyTo}><input className="ainput" type="email" value={c.replyTo} onChange={(e) => set('replyTo', e.target.value)} /></Field>
              <Field label="Recevoir les messages du formulaire Contact" error={err.contactTo} hint="Vide = e-mail de contact des Paramètres"><input className="ainput" type="email" value={c.contactTo} onChange={(e) => set('contactTo', e.target.value)} /></Field>
            </div>
          </section>
        </div>
        <div className="stack">
          <section className="card">
            <h2>Tester l’envoi</h2>
            <p className="muted small">Enregistrez d’abord vos réglages, puis envoyez un e-mail de test.</p>
            <div className="form-grid">
              <Field label="Envoyer à" className="span-2"><input className="ainput" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="votre@email.com (vide = votre compte)" /></Field>
            </div>
            <button className="abtn abtn--primary" disabled={busy || dirty} onClick={test}>Envoyer un e-mail de test</button>
            {dirty && <small className="muted"> Enregistrez avant de tester.</small>}
            {result && <p role="status" style={{ marginTop: 12, color: result.ok ? 'var(--a-green)' : 'var(--a-red)', fontWeight: 600 }}>{result.text}</p>}
          </section>
          <section className="card">
            <h2>Journal des envois</h2>
            {logs.length === 0 ? <p className="muted small">Aucun e-mail envoyé pour le moment.</p> : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
                {logs.slice(0, 15).map((l) => (
                  <li key={l.id} style={{ display: 'grid', gap: 2, fontSize: 13 }}>
                    <span><Badge tone={l.status === 'sent' ? 'green' : 'red'}>{l.status === 'sent' ? 'Envoyé' : 'Échec'}</Badge> <b>{l.to}</b> · {l.type}</span>
                    <small className="muted">{l.subject} · {fmtDateTime(l.date)}{l.error ? ` · ${l.error}` : ''}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
