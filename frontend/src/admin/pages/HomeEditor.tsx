import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api'
import i18n from '../../i18n'
import { saveHome, updateSettings, useDb } from '../../db/store'
import type { HomeContent, L3 } from '../../db/types'
import { EMPTY_HOME } from '../../hooks/useHome'
import { useAuth } from '../auth'
import { Field, ImageInput, PageHead, Toggle, useToast } from '../ui'
import { HeroPage } from './CrudPages'

type TabKey = 'announce' | 'hero' | 'usps' | 'sections' | 'footer' | 'anim'
const TABS: [TabKey, string][] = [['announce', 'Barre d’annonce'], ['hero', 'Diaporama (images)'], ['usps', '3 avantages'], ['sections', 'Sections'], ['footer', 'Pied de page & réseaux'], ['anim', 'Animations']]
const LANGS = [['fr', 'Français'], ['en', 'English'], ['ar', 'العربية']] as const

/** Texte par défaut du site (affiché en gris quand le champ est vide) : il est utilisé tant que rien n'est saisi. */
const dflt = (key: string, lang: 'fr' | 'en' | 'ar', opts?: Record<string, unknown>) => String(i18n.getFixedT(lang)(key, opts))

/** Saisie d'un texte en 3 langues ; vide = texte par défaut. */
function L3Input({ label, value, onChange, defKey, defOpts, area, hint }: { label: string; value: L3; onChange: (v: L3) => void; defKey?: string; defOpts?: Record<string, unknown>; area?: boolean; hint?: string }) {
  return (
    <fieldset className="span-2 l3">
      <legend>{label}</legend>
      {LANGS.map(([l, name]) => {
        const ph = defKey ? dflt(defKey, l, defOpts) : ''
        return (
          <Field key={l} label={name} hint={l === 'fr' ? hint : undefined}>
            {area
              ? <textarea className="ainput" rows={2} dir={l === 'ar' ? 'rtl' : 'ltr'} value={value[l]} placeholder={ph} maxLength={500} onChange={(e) => onChange({ ...value, [l]: e.target.value })} />
              : <input className="ainput" dir={l === 'ar' ? 'rtl' : 'ltr'} value={value[l]} placeholder={ph} maxLength={500} onChange={(e) => onChange({ ...value, [l]: e.target.value })} />}
          </Field>
        )
      })}
    </fieldset>
  )
}

export default function HomeEditor() {
  const db = useDb()
  const toast = useToast()
  const { user } = useAuth()
  const isSuper = user?.role === 'superadmin'
  const [tab, setTab] = useState<TabKey>('announce')
  const base: HomeContent = { ...EMPTY_HOME, ...(db.home ?? {}) }
  const [h, setH] = useState<HomeContent>(base)
  const [soc, setSoc] = useState({ instagram: db.settings.instagram, tiktok: db.settings.tiktok, facebook: db.settings.facebook })
  const [err, setErr] = useState<Record<string, string>>({})
  const dirty = JSON.stringify(h) !== JSON.stringify(base) || JSON.stringify(soc) !== JSON.stringify({ instagram: db.settings.instagram, tiktok: db.settings.tiktok, facebook: db.settings.facebook })

  const set = <K extends keyof HomeContent>(k: K, v: HomeContent[K]) => setH((x) => ({ ...x, [k]: v }))
  const setUsp = (i: number, k: 'title' | 'text', v: L3) => setH((x) => ({ ...x, usps: x.usps.map((u, n) => (n === i ? { ...u, [k]: v } : u)) }))

  const save = async () => {
    const e: Record<string, string> = {}
    for (const k of ['instagram', 'tiktok', 'facebook'] as const) if (soc[k] && !/^https:\/\//.test(soc[k])) e[k] = 'Doit commencer par https://'
    setErr(e)
    if (Object.keys(e).length) return toast('Corrigez les champs en erreur', 'err')
    try {
      await saveHome(h)
      if (isSuper && JSON.stringify(soc) !== JSON.stringify({ instagram: db.settings.instagram, tiktok: db.settings.tiktok, facebook: db.settings.facebook })) await updateSettings(soc)
      toast('Page d’accueil enregistrée : visible tout de suite sur le site')
    } catch (x) {
      if (x instanceof ApiError) { setErr(x.errors); toast(x.message, 'err') } else toast('Erreur réseau', 'err')
    }
  }

  const amountHint = 'Écrivez {amount} pour afficher automatiquement le seuil de livraison gratuite.'

  return (
    <>
      <PageHead title="Page d’accueil" sub="Modifiez ici les textes, les images et les animations de la page d’accueil. Un champ vide = le texte par défaut du site."
        actions={tab === 'hero' ? <Link className="abtn" to="/" target="_blank">Voir le site ↗</Link> : <><button className="abtn" disabled={!dirty} onClick={() => { setH(base); setErr({}) }}>Annuler</button><button className="abtn abtn--primary" disabled={!dirty} onClick={save}>Enregistrer</button></>} />

      <div className="tabs" role="tablist">
        {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      <div style={{ height: 16 }} />

      {tab === 'announce' && (
        <section className="card">
          <h2>Barre d’annonce (tout en haut du site)</h2>
          <div className="form-grid">
            <div className="span-2"><Toggle checked={h.announce.enabled} onChange={(v) => set('announce', { ...h.announce, enabled: v })} label="Afficher la barre d’annonce" /></div>
            <L3Input label="Texte de la barre" value={h.announce.text} onChange={(v) => set('announce', { ...h.announce, text: v })} defKey="announcement" defOpts={{ amount: '{amount}' }} hint={amountHint} />
          </div>
          <p className="muted small">Aperçu : <strong>{(h.announce.text.fr || dflt('announcement', 'fr', { amount: '{amount}' })).replace('{amount}', `${db.settings.freeShippingThreshold.toLocaleString('fr-FR')} ${db.settings.currency}`)}</strong></p>
        </section>
      )}

      {tab === 'hero' && (
        <>
          <p className="muted">Images (ou vidéos), titres, textes et boutons du grand diaporama du haut de la page. Ajoutez, modifiez, supprimez ou réordonnez les slides ci-dessous.</p>
          <HeroPage />
        </>
      )}

      {tab === 'usps' && (
        <div className="stack">
          {h.usps.map((u, i) => (
            <section className="card" key={i}>
              <h2>Avantage {i + 1}</h2>
              <div className="form-grid">
                <L3Input label="Titre" value={u.title} onChange={(v) => setUsp(i, 'title', v)} defKey={`home.usp${i + 1}`} />
                <L3Input label="Texte" value={u.text} onChange={(v) => setUsp(i, 'text', v)} defKey={`home.usp${i + 1}t`} area />
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === 'sections' && (
        <div className="stack">
          <section className="card"><h2>Catégories</h2><div className="form-grid"><L3Input label="Titre de la section" value={h.categoriesTitle} onChange={(v) => set('categoriesTitle', v)} defKey="home.categories" /></div></section>
          <section className="card">
            <h2>Concept (bloc image + texte)</h2>
            <div className="form-grid">
              <Field label="Petit titre (au-dessus)" error={err['concept.eyebrow']}><input className="ainput" value={h.concept.eyebrow} placeholder="BAIA" maxLength={60} onChange={(e) => set('concept', { ...h.concept, eyebrow: e.target.value })} /></Field>
              <div className="span-2"><ImageInput label="Image du bloc" value={h.concept.img} onChange={(v) => set('concept', { ...h.concept, img: v })} />{err['concept.img'] && <small className="afield__err">{err['concept.img']}</small>}</div>
              <L3Input label="Titre" value={h.concept.title} onChange={(v) => set('concept', { ...h.concept, title: v })} defKey="home.concept" />
              <L3Input label="Texte" value={h.concept.text} onChange={(v) => set('concept', { ...h.concept, text: v })} defKey="home.conceptText" area />
              <L3Input label="Texte du bouton" value={h.concept.cta} onChange={(v) => set('concept', { ...h.concept, cta: v })} defKey="nav.editorial" />
            </div>
          </section>
          <section className="card"><h2>Choix de la semaine</h2><div className="form-grid"><L3Input label="Titre de la section" value={h.weekPickTitle} onChange={(v) => set('weekPickTitle', v)} defKey="home.weekPick" /></div></section>
          <section className="card">
            <h2>Actualité des marques</h2>
            <p className="muted small">Les cartes se gèrent dans <Link to="/admin/brand-news">Actualité des marques</Link>.</p>
            <div className="form-grid"><L3Input label="Titre de la section" value={h.newsTitle} onChange={(v) => set('newsTitle', v)} defKey="home.newsTitle" /></div>
          </section>
          <section className="card">
            <h2>Marque du mois</h2>
            <p className="muted small">La marque et son image se choisissent dans Catalogue → Marques (« marque du mois »).</p>
            <div className="form-grid">
              <L3Input label="Titre (vide = nom de la marque)" value={h.brandMonth.title} onChange={(v) => set('brandMonth', { ...h.brandMonth, title: v })} />
              <L3Input label="Texte" value={h.brandMonth.text} onChange={(v) => set('brandMonth', { ...h.brandMonth, text: v })} defKey="home.brandMonthText" area />
              <L3Input label="Texte du bouton" value={h.brandMonth.cta} onChange={(v) => set('brandMonth', { ...h.brandMonth, cta: v })} defKey="home.discoverBrand" />
            </div>
          </section>
          <section className="card">
            <h2>TikTok / Instagram</h2>
            <p className="muted small">Les vignettes se gèrent dans <Link to="/admin/social">Réseaux sociaux</Link>.</p>
            <div className="form-grid"><L3Input label="Titre de la section" value={h.socialTitle} onChange={(v) => set('socialTitle', v)} defKey="home.social" /></div>
          </section>
          <section className="card">
            <h2>Newsletter</h2>
            <div className="form-grid">
              <L3Input label="Titre" value={h.newsletter.title} onChange={(v) => set('newsletter', { ...h.newsletter, title: v })} defKey="home.newsletterTitle" />
              <L3Input label="Texte" value={h.newsletter.text} onChange={(v) => set('newsletter', { ...h.newsletter, text: v })} defKey="home.newsletterText" area />
              <L3Input label="Texte du bouton" value={h.newsletter.cta} onChange={(v) => set('newsletter', { ...h.newsletter, cta: v })} defKey="home.newsletterCta" />
            </div>
          </section>
        </div>
      )}

      {tab === 'footer' && (
        <div className="stack">
          <section className="card">
            <h2>Réseaux sociaux du pied de page</h2>
            {!isSuper && <p className="muted small">Seul le superadmin peut modifier ces liens.</p>}
            <div className="form-grid">
              {(['instagram', 'tiktok', 'facebook'] as const).map((k) => (
                <Field key={k} label={k === 'tiktok' ? 'TikTok' : k[0].toUpperCase() + k.slice(1)} error={err[k]} className="span-2" hint="Adresse complète, commence par https://">
                  <input className="ainput" disabled={!isSuper} value={soc[k]} onChange={(e) => setSoc((x) => ({ ...x, [k]: e.target.value }))} placeholder={`https://www.${k}.com/votre-compte`} />
                </Field>
              ))}
            </div>
          </section>
          <section className="card">
            <h2>Textes du pied de page</h2>
            <div className="form-grid">
              <L3Input label="Présentation (sous le logo)" value={h.footer.about} onChange={(v) => set('footer', { ...h.footer, about: v })} defKey="footer.about" area />
              <L3Input label="Mention de paiement" value={h.footer.pay} onChange={(v) => set('footer', { ...h.footer, pay: v })} defKey="footer.pay" />
            </div>
          </section>
        </div>
      )}

      {tab === 'anim' && (
        <section className="card">
          <h2>Animations de la page d’accueil</h2>
          <p className="muted">Apparition des sections au défilement, zoom du diaporama, étincelles, reflets, cartes qui se soulèvent, etc. Les visiteurs qui ont réglé leur appareil sur « réduire les animations » ne les voient jamais.</p>
          <Toggle checked={h.animations} onChange={(v) => set('animations', v)} label="Activer les animations du site" />
        </section>
      )}
    </>
  )
}
