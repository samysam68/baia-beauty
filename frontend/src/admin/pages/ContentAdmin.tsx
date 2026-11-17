import { useState } from 'react'
import { ApiError } from '../../api'
import { refreshColl, remove, upsert, useDb } from '../../db/store'
import type { CmsPage, ContactMessage, Faq, L3, TeamMember } from '../../db/types'
import { fmtDateTime } from '../csv'
import Crud from '../Crud'
import { Badge, Field, ImageInput, PageHead, Toggle, useConfirm, useToast } from '../ui'

const LANGS = [['fr', 'Français'], ['en', 'English'], ['ar', 'العربية']] as const

function PageEditor({ page }: { page: CmsPage }) {
  const toast = useToast()
  const [v, setV] = useState<CmsPage>(page)
  const [lang, setLang] = useState<keyof L3>('fr')
  const [err, setErr] = useState<Record<string, string>>({})
  const dirty = JSON.stringify(v) !== JSON.stringify(page)
  const save = async () => {
    try { await upsert('pages', { ...v }, v.title.fr); setErr({}); toast('Page enregistrée') } catch (e) { if (e instanceof ApiError) setErr(e.errors) }
  }
  return (
    <section className="card">
      <h2>{page.key === 'about' ? 'Page « À propos »' : 'Page « Contact » (texte d’introduction)'} <small className="muted">/{page.key}</small></h2>
      <div style={{ display: 'flex', gap: 8, margin: '8px 0 14px' }}>
        {LANGS.map(([k, l]) => <button key={k} className={`abtn${lang === k ? ' abtn--primary' : ''}`} onClick={() => setLang(k)}>{l}</button>)}
      </div>
      <div className="form-grid">
        <Field label="Titre" error={err.title} className="span-2"><input className="ainput" dir={lang === 'ar' ? 'rtl' : 'ltr'} value={v.title[lang]} onChange={(e) => setV({ ...v, title: { ...v.title, [lang]: e.target.value } })} /></Field>
        <Field label="Texte" className="span-2" hint="Séparez les paragraphes par une ligne vide."><textarea className="ainput" rows={10} dir={lang === 'ar' ? 'rtl' : 'ltr'} value={v.body[lang]} onChange={(e) => setV({ ...v, body: { ...v.body, [lang]: e.target.value } })} /></Field>
      </div>
      {page.key === 'about' && <ImageInput label="Image (optionnelle)" value={v.img} onChange={(x) => setV({ ...v, img: x })} />}
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginTop: 12 }}>
        <Toggle checked={v.published} onChange={(x) => setV({ ...v, published: x })} label="Page publiée" />
        <button className="abtn" disabled={!dirty} onClick={() => setV(page)}>Annuler</button>
        <button className="abtn abtn--primary" disabled={!dirty} onClick={save}>Enregistrer</button>
      </div>
    </section>
  )
}

export function PagesAdmin() {
  const db = useDb()
  return (
    <>
      <PageHead title="Pages « À propos » et « Contact »" sub="Textes en français, anglais et arabe. Les coordonnées de la page Contact viennent de Paramètres." />
      <div className="stack">{db.pages.map((p) => <PageEditor key={p.id} page={p} />)}</div>
    </>
  )
}

export function FaqAdmin() {
  return (
    <Crud<Faq> title="FAQ" sub="Questions fréquentes affichées sur la page /faq (et reprises par Google)" coll="faqs" noun="Question" newLabel="+ Nouvelle question"
      nameOf={(f) => f.question.fr} search={(f) => f.question.fr}
      columns={[
        { key: 'q', label: 'Question', sort: (f) => f.question.fr, render: (f) => <strong>{f.question.fr}</strong> },
        { key: 'order', label: 'Ordre', align: 'center', sort: (f) => f.order, render: (f) => f.order },
        { key: 'active', label: 'État', render: (f) => (f.active ? <Badge tone="green">Visible</Badge> : <Badge>Masquée</Badge>) },
      ]}
      fields={[
        { key: 'question', label: 'Question', type: 'l3', required: true },
        { key: 'answer', label: 'Réponse', type: 'l3area', required: true },
        { key: 'order', label: 'Ordre', type: 'number', min: 0 },
        { key: 'active', label: 'Visible sur le site', type: 'checkbox' },
      ]}
      defaults={() => ({ question: { fr: '', en: '', ar: '' }, answer: { fr: '', en: '', ar: '' }, order: 99, active: true })}
    />
  )
}

export function TeamAdmin() {
  return (
    <Crud<TeamMember> title="Équipe" sub="Membres affichés sur la page publique /team (« Notre équipe »)" coll="team" noun="Membre" newLabel="+ Ajouter un membre"
      nameOf={(m) => m.name} search={(m) => m.name + ' ' + m.role.fr}
      columns={[
        { key: 'photo', label: 'Photo', render: (m) => (m.img ? <img src={m.img} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8 }} /> : <span className="muted">—</span>) },
        { key: 'name', label: 'Nom', sort: (m) => m.name, render: (m) => <strong>{m.name}</strong> },
        { key: 'role', label: 'Fonction', render: (m) => m.role.fr },
        { key: 'order', label: 'Ordre', align: 'center', sort: (m) => m.order, render: (m) => m.order },
        { key: 'active', label: 'État', render: (m) => (m.active ? <Badge tone="green">Visible</Badge> : <Badge>Masqué</Badge>) },
      ]}
      fields={[
        { key: 'name', label: 'Nom et prénom', type: 'text', required: true },
        { key: 'role', label: 'Fonction / titre', type: 'l3' },
        { key: 'bio', label: 'Présentation courte', type: 'l3area' },
        { key: 'img', label: 'Photo', type: 'image' },
        { key: 'order', label: 'Ordre d’affichage', type: 'number', min: 0 },
        { key: 'active', label: 'Visible sur le site', type: 'checkbox' },
      ]}
      defaults={() => ({ name: '', role: { fr: '', en: '', ar: '' }, bio: { fr: '', en: '', ar: '' }, img: '', order: 99, active: true })}
    />
  )
}

export function MessagesAdmin() {
  const db = useDb()
  const toast = useToast()
  const [ask, confirmNode] = useConfirm()
  const [open, setOpen] = useState<number | null>(null)
  const list = [...db.messages].sort((a, b) => b.date.localeCompare(a.date))
  const unread = list.filter((m) => m.status === 'new').length
  const toggle = async (m: ContactMessage) => { try { await upsert('messages', { id: m.id, status: m.status === 'new' ? 'read' : 'new' }); } catch { /* toast global */ } }
  const del = (m: ContactMessage) => ask(`Supprimer le message de ${m.name} ?`, () => { remove('messages', m.id).then(() => toast('Message supprimé')).catch(() => undefined) })
  return (
    <>
      <PageHead title="Messages du formulaire de contact" sub={`${list.length} message(s) · ${unread} non lu(s)`} actions={<button className="abtn" onClick={() => void refreshColl('messages')}>Actualiser</button>} />
      {list.length === 0 ? <div className="card"><p className="muted">Aucun message pour le moment.</p></div> : (
        <div className="stack">
          {list.map((m) => (
            <section key={m.id} className="card" style={{ borderInlineStart: m.status === 'new' ? '4px solid var(--a-pink)' : undefined }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <strong>{m.subject}</strong> {m.status === 'new' && <Badge tone="blue">Nouveau</Badge>}
                  <div className="muted small">{m.name} · <a href={`mailto:${m.email}`}>{m.email}</a>{m.phone ? ` · ${m.phone}` : ''} · {fmtDateTime(m.date)}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="abtn" onClick={() => { setOpen(open === m.id ? null : m.id); if (m.status === 'new') void toggle(m) }}>{open === m.id ? 'Réduire' : 'Lire'}</button>
                  <a className="abtn abtn--primary" href={`mailto:${m.email}?subject=${encodeURIComponent('Re: ' + m.subject)}`}>Répondre</a>
                  <button className="abtn abtn--ghost" onClick={() => void toggle(m)}>{m.status === 'new' ? 'Marquer lu' : 'Marquer non lu'}</button>
                  <button className="abtn abtn--ghost" onClick={() => void del(m)}>Supprimer</button>
                </div>
              </div>
              {open === m.id && <p style={{ whiteSpace: 'pre-wrap', marginTop: 12, lineHeight: 1.6 }}>{m.message}</p>}
            </section>
          ))}
        </div>
      )}
      {confirmNode}
    </>
  )
}
