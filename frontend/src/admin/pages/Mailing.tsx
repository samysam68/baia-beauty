import { useState } from 'react'
import { ApiError } from '../../api'
import { createCampaign, upsert, useDb } from '../../db/store'
import type { Subscriber } from '../../db/types'
import Crud from '../Crud'
import { downloadCsv, fmtDateTime } from '../csv'
import { Badge, DataTable, Field, Modal, PageHead, useToast } from '../ui'

const SOURCES = [{ value: 'popup', label: 'Popup d’accueil' }, { value: 'footer', label: 'Pied de page' }, { value: 'checkout', label: 'Commande' }, { value: 'account', label: 'Compte client' }, { value: 'admin', label: 'Ajout manuel' }]

export default function MailingPage() {
  const [tab, setTab] = useState<'subs' | 'camp'>('subs')
  return (
    <>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'subs'} className={tab === 'subs' ? 'is-on' : ''} onClick={() => setTab('subs')}>Abonnés</button>
        <button role="tab" aria-selected={tab === 'camp'} className={tab === 'camp' ? 'is-on' : ''} onClick={() => setTab('camp')}>Campagnes</button>
      </div>
      {tab === 'subs' ? <Subscribers /> : <Campaigns />}
    </>
  )
}

function Subscribers() {
  const toast = useToast()
  const [source, setSource] = useState('all')
  const [lang, setLang] = useState('all')
  const [active, setActive] = useState('all')
  const [importing, setImporting] = useState(false)
  const [text, setText] = useState('')
  const db = useDb()

  const filtered = (all: Subscriber[]) => all.filter((s) => (source === 'all' || s.source === source) && (lang === 'all' || s.lang === lang) && (active === 'all' || String(s.active) === active)).sort((a, b) => b.date.localeCompare(a.date))

  const doImport = async () => {
    const emails = [...new Set(text.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))]
    const ok = emails.filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    let added = 0
    for (const e of ok) { try { await upsert('subscribers', { email: e, source: 'admin', lang: 'fr', active: true }); added++ } catch { /* doublon */ } }
    toast(`${added} adresse(s) ajoutée(s) · ${emails.length - ok.length} invalide(s) · ${ok.length - added} déjà présente(s)`, added ? 'ok' : 'err')
    setImporting(false); setText('')
  }

  return (
    <>
      <Crud<Subscriber> title="Mailing list" sub={`${db.subscribers.filter((s) => s.active).length} abonnés actifs sur ${db.subscribers.length}`} coll="subscribers" noun="Abonné"
        nameOf={(s) => s.email} search={(s) => s.email} newLabel="+ Ajouter un abonné" rows={filtered}
        toolbar={<>
          <button className="abtn" onClick={() => setImporting(true)}>Importer une liste</button>
          <button className="abtn" onClick={() => downloadCsv('abonnes.csv', [['Email', 'Source', 'Langue', 'Code promo envoyé', 'Date', 'Actif'], ...filtered(db.subscribers).map((s) => [s.email, SOURCES.find((x) => x.value === s.source)?.label, s.lang, s.promo, fmtDateTime(s.date), s.active ? 'Oui' : 'Non'])])}>Exporter CSV</button>
        </>}
        filters={<>
          <Field label="Source"><select className="ainput" value={source} onChange={(e) => setSource(e.target.value)}><option value="all">Toutes</option>{SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></Field>
          <Field label="Langue"><select className="ainput" value={lang} onChange={(e) => setLang(e.target.value)}><option value="all">Toutes</option><option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option></select></Field>
          <Field label="État"><select className="ainput" value={active} onChange={(e) => setActive(e.target.value)}><option value="all">Tous</option><option value="true">Abonnés</option><option value="false">Désabonnés</option></select></Field>
        </>}
        columns={[
          { key: 'email', label: 'E-mail', sort: (s) => s.email, render: (s) => <strong>{s.email}</strong> },
          { key: 'source', label: 'Source', render: (s) => SOURCES.find((x) => x.value === s.source)?.label },
          { key: 'lang', label: 'Langue', render: (s) => s.lang.toUpperCase() },
          { key: 'date', label: 'Inscrit le', sort: (s) => s.date, render: (s) => fmtDateTime(s.date) },
          { key: 'active', label: 'État', render: (s) => <Badge tone={s.active ? 'green' : 'gray'}>{s.active ? 'Abonné' : 'Désabonné'}</Badge> },
        ]}
        fields={[
          { key: 'email', label: 'E-mail', type: 'email', required: true },
          { key: 'source', label: 'Source', type: 'select', options: SOURCES },
          { key: 'lang', label: 'Langue', type: 'select', options: [{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }] },
          { key: 'active', label: 'Abonné actif (décocher = désabonné)', type: 'checkbox' },
        ]}
        defaults={() => ({ email: '', source: 'admin', lang: 'fr', date: new Date().toISOString(), active: true })}
        validate={(v, all, ed) => (all.some((s) => s.email.toLowerCase() === String(v.email).trim().toLowerCase() && s.id !== ed?.id) ? { email: 'Adresse déjà dans la liste' } : {})}
      />
      {importing && (
        <Modal title="Importer des adresses e-mail" onClose={() => setImporting(false)}
          footer={<><button className="abtn" onClick={() => setImporting(false)}>Annuler</button><button className="abtn abtn--primary" disabled={!text.trim()} onClick={doImport}>Importer</button></>}>
          <Field label="Adresses (séparées par des espaces, virgules ou retours à la ligne)"><textarea className="ainput" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="amel@mail.com, sarra@mail.com…" /></Field>
          <p className="muted small">Les doublons et adresses invalides sont ignorés.</p>
        </Modal>
      )}
    </>
  )
}

function Campaigns() {
  const db = useDb()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [c, setC] = useState({ subject: '', body: '', lang: 'all', source: 'all' })
  const audience = db.subscribers.filter((s) => s.active && (c.lang === 'all' || s.lang === c.lang) && (c.source === 'all' || s.source === c.source))
  const send = async () => {
    if (!c.subject.trim() || !c.body.trim()) return toast('Objet et message requis', 'err')
    if (!audience.length) return toast('Aucun destinataire', 'err')
    // NB : l'envoi réel nécessite un serveur SMTP / service d'e-mail (Symfony Mailer) — la campagne est enregistrée en base.
    try {
      await createCampaign({ subject: c.subject.trim(), body: c.body.trim(), lang: c.lang, source: c.source })
      toast(`Campagne enregistrée pour ${audience.length} destinataire(s)`); setOpen(false); setC({ subject: '', body: '', lang: 'all', source: 'all' })
    } catch (e) { toast(e instanceof ApiError ? e.message : 'Erreur réseau', 'err') }
  }
  return (
    <>
      <PageHead title="Campagnes e-mail" sub="Historique des envois — l’envoi réel sera branché sur Symfony Mailer" actions={<button className="abtn abtn--primary" onClick={() => setOpen(true)}>+ Nouvelle campagne</button>} />
      <DataTable rowKey={(r) => r.id} rows={[...db.campaigns].sort((a, b) => b.date.localeCompare(a.date))} pageSize={10}
        columns={[
          { key: 'subject', label: 'Objet', sort: (r) => r.subject, render: (r) => <><strong>{r.subject}</strong><small className="sub">{r.body.slice(0, 90)}{r.body.length > 90 ? '…' : ''}</small></> },
          { key: 'segment', label: 'Segment', render: (r) => r.segment },
          { key: 'recipients', label: 'Destinataires', align: 'center', sort: (r) => r.recipients, render: (r) => r.recipients },
          { key: 'date', label: 'Date', sort: (r) => r.date, render: (r) => fmtDateTime(r.date) },
          { key: 'by', label: 'Par', render: (r) => r.by },
        ]} />
      {open && (
        <Modal title="Nouvelle campagne" onClose={() => setOpen(false)} wide
          footer={<><button className="abtn" onClick={() => setOpen(false)}>Annuler</button><button className="abtn abtn--primary" onClick={send}>Envoyer à {audience.length} abonné(s)</button></>}>
          <div className="form-grid">
            <Field label="Langue ciblée"><select className="ainput" value={c.lang} onChange={(e) => setC({ ...c, lang: e.target.value })}><option value="all">Toutes</option><option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option></select></Field>
            <Field label="Source"><select className="ainput" value={c.source} onChange={(e) => setC({ ...c, source: e.target.value })}><option value="all">Toutes</option>{SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></Field>
            <Field label="Objet" className="span-2"><input className="ainput" value={c.subject} onChange={(e) => setC({ ...c, subject: e.target.value })} maxLength={150} /></Field>
            <Field label="Message" className="span-2"><textarea className="ainput" rows={6} value={c.body} onChange={(e) => setC({ ...c, body: e.target.value })} maxLength={3000} /></Field>
          </div>
        </Modal>
      )}
    </>
  )
}
