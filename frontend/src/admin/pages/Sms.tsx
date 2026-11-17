import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { fmtDateTime } from '../csv'
import { Badge, DataTable, Field, PageHead, useToast, type Column } from '../ui'

interface Log { id: number; date: string; phone: string; type: string; message: string; provider: string; status: 'queued' | 'sent' | 'failed'; error: string | null; orderId: number | null }
interface Provider { id: string; label: string; configured: boolean; active: boolean }

const TYPE = { otp: 'Code (OTP)', order: 'Commande', marketing: 'Test / marketing' } as const

export default function SmsPage() {
  const toast = useToast()
  const [logs, setLogs] = useState<Log[] | null>(null)
  const [providers, setProviders] = useState<Provider[]>([])
  const [phone, setPhone] = useState('')
  const [country, setCountry] = useState('DZ')
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => api<{ logs: Log[]; providers: Provider[] }>('GET', '/api/admin/sms').then((r) => { setLogs(r.logs); setProviders(r.providers) }).catch(() => setLogs([])), [])
  useEffect(() => { void load() }, [load])

  const test = async () => {
    setBusy(true)
    try {
      const r = await api<{ ok: boolean; status: string; error: string | null }>('POST', '/api/admin/sms/test', { phone, country })
      toast(r.ok ? 'SMS de test enregistré / envoyé' : `Échec : ${r.error ?? r.status}`, r.ok ? 'ok' : 'err')
      await load()
    } catch (e) { if (!(e instanceof ApiError)) toast('Erreur réseau', 'err') } finally { setBusy(false) }
  }

  const active = providers.find((p) => p.active)
  const cols: Column<Log>[] = [
    { key: 'date', label: 'Date', sort: (l) => l.date, render: (l) => fmtDateTime(l.date) },
    { key: 'phone', label: 'Téléphone', render: (l) => l.phone },
    { key: 'type', label: 'Type', sort: (l) => l.type, render: (l) => TYPE[l.type as keyof typeof TYPE] ?? l.type },
    { key: 'message', label: 'Message', render: (l) => <div style={{ whiteSpace: 'normal', minWidth: 240, maxWidth: 440 }}>{l.message}{l.error && <small className="sub" style={{ color: 'var(--a-red)' }}>{l.error}</small>}</div> },
    { key: 'provider', label: 'Fournisseur', render: (l) => l.provider },
    { key: 'status', label: 'Statut', sort: (l) => l.status, render: (l) => <Badge tone={l.status === 'sent' ? (l.provider === 'simulation' ? 'blue' : 'green') : l.status === 'failed' ? 'red' : 'gray'}>{l.status === 'sent' ? (l.provider === 'simulation' ? 'Simulé' : 'Envoyé') : l.status === 'failed' ? 'Échec' : 'En file'}</Badge> },
  ]

  return (
    <>
      <PageHead title="SMS" sub="Confirmation de commande, suivi de livraison et code de vérification (OTP)" actions={<Link className="abtn" to="/admin/settings">Réglages SMS</Link>} />

      <section className="card">
        <h2>Fournisseur actif : {active?.label ?? '—'}</h2>
        {active?.id === 'simulation' && <p className="muted">Mode simulation : aucun SMS n'est réellement envoyé, les messages sont seulement enregistrés ci-dessous. Choisissez Twilio ou Infobip dans Paramètres et renseignez leurs identifiants dans <code>backend/.env.local</code> pour envoyer de vrais SMS.</p>}
        <div className="integ">
          {providers.map((p) => (
            <div key={p.id}><b>{p.label}</b><small>{p.id === 'simulation' ? 'Toujours disponible' : p.configured ? <span className="tag-ok">Identifiants configurés</span> : <span className="tag-ko">Identifiants manquants</span>}{p.active ? ' · actif' : ''}</small></div>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Envoyer un SMS de test</h2>
        <div className="filters-bar__grid">
          <Field label="Pays"><select className="ainput" value={country} onChange={(e) => setCountry(e.target.value)}><option value="DZ">Algérie (+213)</option><option value="TN">Tunisie (+216)</option></select></Field>
          <Field label="Numéro" hint="Ex. 0551234567 (Algérie) ou 22123456 (Tunisie)"><input className="ainput" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" /></Field>
          <div style={{ display: 'flex', alignItems: 'end' }}><button className="abtn abtn--primary" onClick={test} disabled={busy || !phone.trim()}>Envoyer le test</button></div>
        </div>
      </section>

      <section className="card">
        <h2>Choisir un fournisseur — critères de comparaison</h2>
        <p className="muted">Le cahier des charges demande de choisir la solution la moins chère et la plus adaptée à l'Algérie et à la Tunisie. Les tarifs changent selon le volume et le pays : demandez un devis à chaque fournisseur avec les critères ci-dessous.</p>
        <div className="dtable__wrap"><table className="cmp">
          <thead><tr><th>Critère à comparer</th><th>Twilio</th><th>Infobip</th><th>Opérateurs / agrégateurs locaux (DZ, TN)</th></tr></thead>
          <tbody>
            <tr><td>Prix par SMS vers l'Algérie / la Tunisie</td><td colSpan={3}>À demander (grille tarifaire par pays et par opérateur destinataire)</td></tr>
            <tr><td>Nom d'expéditeur personnalisé (« BAIA »)</td><td colSpan={3}>À vérifier : l'enregistrement du nom d'expéditeur est souvent obligatoire dans la région</td></tr>
            <tr><td>Délivrabilité réelle vers Djezzy / Mobilis / Ooredoo / Tunisie Telecom</td><td colSpan={3}>À tester avec quelques numéros avant de s'engager</td></tr>
            <tr><td>API / intégration</td><td>Intégrée (API REST)</td><td>Intégrée (API REST)</td><td>À développer selon l'API du fournisseur</td></tr>
            <tr><td>Facturation / paiement</td><td colSpan={3}>Devise, moyen de paiement accepté, abonnement mensuel minimum éventuel</td></tr>
          </tbody>
        </table></div>
      </section>

      <h2 style={{ margin: 0 }}>Journal des SMS</h2>
      {logs === null ? <p className="muted">Chargement…</p> : <DataTable columns={cols} rows={logs} rowKey={(l) => l.id} pageSize={12} empty="Aucun SMS pour le moment" />}
    </>
  )
}
