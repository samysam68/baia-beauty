import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../api'
import { saveSeoConfig, useDb } from '../../db/store'
import { seoFmt } from '../../seo'
import type { Lang, SeoConfig, SeoTplKey } from '../../db/types'
import { Field, ImageInput, PageHead, Toggle, useToast } from '../ui'

type Tab = 'audit' | 'home' | 'templates' | 'org' | 'tracking' | 'robots'
const TABS: [Tab, string][] = [['audit', 'Audit & aperçu'], ['home', 'Accueil & mots-clés'], ['templates', 'Modèles de pages'], ['org', 'Entreprise & réseaux'], ['tracking', 'Suivi & vérification'], ['robots', 'Robots & sitemap']]
const LANGS: [Lang, string][] = [['fr', 'Français'], ['en', 'English'], ['ar', 'العربية']]
const TPL: [SeoTplKey, string, string][] = [
  ['product', 'Fiche produit', '{name} {brand} {category} {price} {currency} {site} {description}'],
  ['category', 'Page catégorie', '{category} {site}'],
  ['brand', 'Page marque', '{brand} {site}'],
  ['shop', 'Boutique (tous les produits)', '{site}'],
  ['new', 'Nouveautés', '{site}'],
]

/** Indicateur de longueur : vert dans la plage idéale, orange sinon (Google tronque au-delà). */
function Len({ v, min, max }: { v: string; min: number; max: number }) {
  const n = [...v].length
  const ok = n >= min && n <= max
  return <small style={{ color: ok ? 'var(--a-green)' : 'var(--a-amber)', fontWeight: 600 }}>{n} caractères · idéal {min}-{max}</small>
}

function Snippet({ title, desc, url }: { title: string; desc: string; url: string }) {
  const cut = (s: string, n: number) => ([...s].length > n ? [...s].slice(0, n - 1).join('') + '…' : s)
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', background: 'var(--bg)' }}>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', direction: 'ltr' }}>{url}</div>
      <div style={{ fontSize: 18, color: '#1a0dab', lineHeight: 1.3, margin: '2px 0' }} dir="auto">{cut(title, 60)}</div>
      <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.45 }} dir="auto">{cut(desc, 158)}</div>
    </div>
  )
}

export default function SeoPage() {
  const db = useDb()
  const toast = useToast()
  const saved = db.seoConfig
  const [c, setC] = useState<SeoConfig | null>(saved ?? null)
  const [tab, setTab] = useState<Tab>('audit')
  const [lang, setLang] = useState<Lang>('fr')
  const [err, setErr] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const dirty = !!c && !!saved && JSON.stringify(c) !== JSON.stringify(saved)

  const audit = useMemo(() => {
    const act = db.products.filter((p) => p.active)
    const noDesc = act.filter((p) => !(p.hasDesc ?? !!p.desc.fr.trim()))
    const noImg = act.filter((p) => !p.img || p.img.includes('/brand/placeholder'))
    const names = new Map<string, number>()
    act.forEach((p) => names.set(p.name.toLowerCase(), (names.get(p.name.toLowerCase()) ?? 0) + 1))
    const dup = act.filter((p) => (names.get(p.name.toLowerCase()) ?? 0) > 1)
    const custom = act.filter((p) => p.metaTitle || p.metaDescription).length
    return { total: act.length, noDesc, noImg, dup, custom }
  }, [db.products])

  if (!c) return <p className="muted">Chargement…</p>
  const base = location.origin
  const set = (fn: (x: SeoConfig) => void) => setC((x) => { const n = structuredClone(x!); fn(n); return n })
  const e = (k: string) => err[k] ?? null

  const save = async () => {
    setBusy(true)
    try { await saveSeoConfig(c); setErr({}); toast('Configuration SEO enregistrée') } catch (ex) {
      if (ex instanceof ApiError) { setErr(ex.errors); toast('Corrigez les champs en erreur', 'err') }
    } finally { setBusy(false) }
  }

  const sample = db.products.find((p) => p.active) ?? null
  const sampleBrand = sample ? db.brands.find((b) => b.id === sample.brandId)?.name : ''
  const vars = { site: c.siteName, currency: db.settings.currency, name: sample?.name ?? 'Azure Lime 50 ml', brand: sampleBrand ?? 'Tom Ford', category: 'Parfums', price: sample ? Math.round(sample.price).toLocaleString('fr-FR') : '44 279', description: '' }

  const checks: { ok: boolean; label: string; hint: string }[] = [
    { ok: c.robots.index, label: 'Le site est ouvert à l’indexation', hint: 'Réglage « Robots & sitemap » — à désactiver seulement pendant les tests.' },
    { ok: /^https:\/\//.test(db.settings.siteUrl), label: 'Adresse publique du site (HTTPS) renseignée', hint: 'Paramètres > Adresse du site. Nécessaire pour les liens canoniques et le sitemap.' },
    { ok: [...c.home.title.fr].length >= 30 && [...c.home.title.fr].length <= 65, label: 'Titre de l’accueil entre 30 et 65 caractères', hint: 'Onglet « Accueil & mots-clés ».' },
    { ok: [...c.home.description.fr].length >= 110 && [...c.home.description.fr].length <= 160, label: 'Description de l’accueil entre 110 et 160 caractères', hint: 'Onglet « Accueil & mots-clés ».' },
    { ok: c.keywords.fr.length >= 5, label: 'Au moins 5 mots-clés en français', hint: 'Onglet « Accueil & mots-clés ».' },
    { ok: !!c.tracking.googleVerification, label: 'Google Search Console vérifié', hint: 'Onglet « Suivi & vérification » : collez le code de la balise meta.' },
    { ok: !!(c.tracking.ga4 || c.tracking.gtm), label: 'Mesure d’audience (GA4 ou GTM) active', hint: 'Onglet « Suivi & vérification ».' },
    { ok: audit.noDesc.length === 0, label: `Tous les produits ont une description (${audit.noDesc.length} sans)`, hint: 'Une description unique par produit améliore beaucoup le classement.' },
    { ok: audit.noImg.length === 0, label: `Tous les produits ont une vraie photo (${audit.noImg.length} sans)`, hint: 'Les images enrichissent les résultats Google.' },
    { ok: audit.dup.length === 0, label: `Aucun nom de produit en double (${audit.dup.length})`, hint: 'Des noms identiques créent des pages concurrentes.' },
    { ok: !!c.social.ogImage, label: 'Image de partage (Facebook, WhatsApp…) définie', hint: 'Onglet « Entreprise & réseaux ».' },
  ]
  const score = Math.round((checks.filter((k) => k.ok).length / checks.length) * 100)

  return (
    <>
      <PageHead title="Configuration SEO" sub="Référencement naturel de BAÏA BEAUTY : titres, descriptions, mots-clés, données structurées, suivi et indexation (superadmin)"
        actions={<><button className="abtn" disabled={!dirty} onClick={() => saved && setC(saved)}>Annuler</button><button className="abtn abtn--primary" disabled={!dirty || busy} onClick={save}>Enregistrer</button></>} />

      <div className="tabs" role="tablist" style={{ marginBottom: 18, flexWrap: 'wrap' }}>
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {(tab === 'home' || tab === 'templates') && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
          {LANGS.map(([k, l]) => <button key={k} className={`abtn${lang === k ? ' abtn--primary' : ''}`} onClick={() => setLang(k)}>{l}</button>)}
        </div>
      )}

      {tab === 'audit' && (
        <div className="grid-2 grid-2--wide">
          <div className="stack">
            <section className="card">
              <h2>Score SEO : {score} %</h2>
              <div style={{ height: 8, borderRadius: 8, background: 'var(--bg-soft)', margin: '8px 0 16px' }}><div style={{ width: `${score}%`, height: 8, borderRadius: 8, background: score >= 80 ? 'var(--a-green)' : score >= 50 ? 'var(--a-amber)' : 'var(--a-red)' }} /></div>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 }}>
                {checks.map((k) => (
                  <li key={k.label} style={{ display: 'flex', gap: 10 }}>
                    <span style={{ color: k.ok ? 'var(--a-green)' : 'var(--a-amber)', fontWeight: 700 }}>{k.ok ? '✓' : '!'}</span>
                    <span><strong>{k.label}</strong>{!k.ok && <small style={{ display: 'block', color: 'var(--text-muted)' }}>{k.hint}</small>}</span>
                  </li>
                ))}
              </ul>
            </section>
            {audit.noDesc.length > 0 && (
              <section className="card">
                <h2>Produits sans description ({audit.noDesc.length})</h2>
                <p className="muted small">Les 10 premiers — complétez-les dans la fiche produit (ou la colonne « Description FR » de l’Excel).</p>
                <ul style={{ margin: 0, paddingInlineStart: 18 }}>{audit.noDesc.slice(0, 10).map((p) => <li key={p.id}><Link to={`/admin/products/${p.id}`}>{p.name}</Link></li>)}</ul>
              </section>
            )}
          </div>
          <div className="stack">
            <section className="card">
              <h2>Aperçu Google</h2>
              <p className="muted small">Accueil</p>
              <Snippet title={c.home.title.fr} desc={c.home.description.fr} url={`${base}/`} />
              <p className="muted small" style={{ marginTop: 14 }}>Fiche produit (exemple : {vars.name})</p>
              <Snippet title={seoFmt(c.templates.product.title.fr, vars)} desc={seoFmt(c.templates.product.description.fr, vars)} url={`${base}/p/${sample?.id ?? 1}`} />
            </section>
            <section className="card">
              <h2>Outils</h2>
              <ul style={{ margin: 0, paddingInlineStart: 18, display: 'grid', gap: 6 }}>
                <li><a href="/sitemap.xml" target="_blank" rel="noreferrer">sitemap.xml</a> · <a href="/robots.txt" target="_blank" rel="noreferrer">robots.txt</a></li>
                <li><a href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Google Search Console</a> (envoyer le sitemap)</li>
                <li><a href="https://search.google.com/test/rich-results" target="_blank" rel="noreferrer">Test des résultats enrichis</a></li>
                <li><a href="https://pagespeed.web.dev/" target="_blank" rel="noreferrer">PageSpeed Insights</a></li>
              </ul>
              <p className="muted small">{audit.total} produits actifs · {audit.custom} avec titre/description personnalisés.</p>
            </section>
          </div>
        </div>
      )}

      {tab === 'home' && (
        <div className="grid-2 grid-2--wide">
          <section className="card">
            <h2>Page d’accueil ({LANGS.find(([k]) => k === lang)?.[1]})</h2>
            <div className="form-grid">
              <Field label="Nom de la marque (dans les titres)" className="span-2" error={e('siteName')}><input className="ainput" value={c.siteName} maxLength={80} onChange={(x) => set((n) => { n.siteName = x.target.value })} /></Field>
              <Field label="Titre de l’accueil" className="span-2" error={e(`home.title.${lang}`)} hint=" "><input className="ainput" dir={lang === 'ar' ? 'rtl' : 'ltr'} value={c.home.title[lang]} onChange={(x) => set((n) => { n.home.title[lang] = x.target.value })} /><Len v={c.home.title[lang]} min={30} max={65} /></Field>
              <Field label="Description de l’accueil" className="span-2" error={e(`home.description.${lang}`)} hint=" "><textarea className="ainput" rows={3} dir={lang === 'ar' ? 'rtl' : 'ltr'} value={c.home.description[lang]} onChange={(x) => set((n) => { n.home.description[lang] = x.target.value })} /><Len v={c.home.description[lang]} min={110} max={160} /></Field>
              <Field label="Slogan" className="span-2" error={e(`tagline.${lang}`)}><input className="ainput" dir={lang === 'ar' ? 'rtl' : 'ltr'} value={c.tagline[lang]} onChange={(x) => set((n) => { n.tagline[lang] = x.target.value })} /></Field>
            </div>
            <p className="muted small" style={{ marginTop: 12 }}>Aperçu :</p>
            <Snippet title={c.home.title[lang]} desc={c.home.description[lang]} url={`${base}/`} />
          </section>
          <section className="card">
            <h2>Mots-clés ({LANGS.find(([k]) => k === lang)?.[1]})</h2>
            <Field label="Un mot-clé ou une expression par ligne" error={e(`keywords.${lang}`)} hint="Pensez à ce que tape votre cliente : « parfum Tom Ford Alger », « crème Clinique Oran »… Maximum 60.">
              <textarea className="ainput" rows={14} dir={lang === 'ar' ? 'rtl' : 'ltr'} value={c.keywords[lang].join('\n')} onChange={(x) => set((n) => { n.keywords[lang] = x.target.value.split('\n') })} />
            </Field>
            <p className="muted small">Les mots-clés alimentent la balise <code>keywords</code> et les données structurées de l’entreprise. Pour que Google vous classe dessus, placez-les aussi naturellement dans les titres, descriptions de produits et articles du blog : c’est ce contenu qui fait le référencement.</p>
          </section>
        </div>
      )}

      {tab === 'templates' && (
        <div className="stack">
          <p className="muted">Ces modèles fabriquent automatiquement le titre et la description de <strong>chaque page</strong> (1 000 produits sans rien saisir). Un titre ou une description écrit à la main dans la fiche produit reste prioritaire. Variables disponibles : <code>{'{name} {brand} {category} {price} {currency} {site} {description}'}</code>.</p>
          {TPL.map(([k, label, vs]) => {
            const t = c.templates[k]
            const v = { ...vars, category: k === 'category' ? 'Parfums' : vars.category }
            return (
              <section className="card" key={k}>
                <h2>{label}</h2>
                <div className="form-grid">
                  <Field label="Modèle de titre" className="span-2" error={e(`templates.${k}.title.${lang}`)} hint=" "><input className="ainput" dir={lang === 'ar' ? 'rtl' : 'ltr'} value={t.title[lang]} onChange={(x) => set((n) => { n.templates[k].title[lang] = x.target.value })} /><Len v={seoFmt(t.title[lang], v)} min={30} max={65} /></Field>
                  <Field label="Modèle de description" className="span-2" error={e(`templates.${k}.description.${lang}`)} hint=" "><textarea className="ainput" rows={2} dir={lang === 'ar' ? 'rtl' : 'ltr'} value={t.description[lang]} onChange={(x) => set((n) => { n.templates[k].description[lang] = x.target.value })} /><Len v={seoFmt(t.description[lang], v)} min={110} max={160} /></Field>
                </div>
                <p className="muted small">Variables utiles ici : {vs}</p>
                <Snippet title={seoFmt(t.title[lang], v)} desc={seoFmt(t.description[lang], v)} url={`${base}/${k === 'product' ? 'p/' + (sample?.id ?? 1) : k === 'category' ? 'c/fragrance' : k === 'brand' ? 'b/1' : k}`} />
              </section>
            )
          })}
        </div>
      )}

      {tab === 'org' && (
        <div className="grid-2 grid-2--wide">
          <section className="card">
            <h2>Entreprise (données structurées Google)</h2>
            <p className="muted small">Nom légal, téléphone, e-mail, adresse et réseaux sociaux se règlent dans « Paramètres ». Ici : le complément pour Google.</p>
            <div className="form-grid">
              <Field label="Ville" error={e('org.city')}><input className="ainput" value={c.org.city} onChange={(x) => set((n) => { n.org.city = x.target.value })} /></Field>
              <Field label="Code postal" error={e('org.postalCode')}><input className="ainput" value={c.org.postalCode} onChange={(x) => set((n) => { n.org.postalCode = x.target.value })} /></Field>
              <Field label="Année de création" error={e('org.foundingYear')}><input className="ainput" inputMode="numeric" maxLength={4} value={c.org.foundingYear} onChange={(x) => set((n) => { n.org.foundingYear = x.target.value })} /></Field>
              <Field label="Pays desservis"><div style={{ display: 'flex', gap: 16, paddingTop: 8 }}>
                {(['DZ', 'TN'] as const).map((k) => <label key={k} style={{ display: 'flex', gap: 6 }}><input type="checkbox" checked={c.org.areaServed.includes(k)} onChange={(x) => set((n) => { n.org.areaServed = x.target.checked ? [...new Set([...n.org.areaServed, k])] : n.org.areaServed.filter((y) => y !== k) })} />{k === 'DZ' ? 'Algérie' : 'Tunisie'}</label>)}
              </div></Field>
            </div>
          </section>
          <section className="card">
            <h2>Partage sur les réseaux</h2>
            <ImageInput label="Image de partage par défaut (1200×630 conseillé)" value={c.social.ogImage} onChange={(v) => set((n) => { n.social.ogImage = v })} />
            {e('social.ogImage') && <p className="afield__err">{e('social.ogImage')}</p>}
            <Field label="Compte X / Twitter (sans @)" error={e('social.twitter')}><input className="ainput" value={c.social.twitter} onChange={(x) => set((n) => { n.social.twitter = x.target.value })} /></Field>
            <p className="muted small">Cette image apparaît quand un lien du site est partagé sur WhatsApp, Facebook, Instagram ou X, quand la page n’a pas sa propre image (les fiches produits utilisent la photo du produit).</p>
          </section>
        </div>
      )}

      {tab === 'tracking' && (
        <section className="card">
          <h2>Vérification des moteurs de recherche</h2>
          <div className="form-grid">
            <Field label="Google Search Console — code de vérification" hint="Uniquement le contenu de l’attribut « content » de la balise meta" error={e('tracking.googleVerification')}><input className="ainput" value={c.tracking.googleVerification} onChange={(x) => set((n) => { n.tracking.googleVerification = x.target.value })} /></Field>
            <Field label="Bing Webmaster — code de vérification" error={e('tracking.bingVerification')}><input className="ainput" value={c.tracking.bingVerification} onChange={(x) => set((n) => { n.tracking.bingVerification = x.target.value })} /></Field>
          </div>
          <h2 style={{ marginTop: 22 }}>Mesure d’audience et publicité</h2>
          <div className="form-grid">
            <Field label="Google Analytics 4" hint="Format G-XXXXXXXXXX" error={e('tracking.ga4')}><input className="ainput" value={c.tracking.ga4} onChange={(x) => set((n) => { n.tracking.ga4 = x.target.value.trim() })} placeholder="G-XXXXXXXXXX" /></Field>
            <Field label="Google Tag Manager" hint="Format GTM-XXXXXXX" error={e('tracking.gtm')}><input className="ainput" value={c.tracking.gtm} onChange={(x) => set((n) => { n.tracking.gtm = x.target.value.trim() })} placeholder="GTM-XXXXXXX" /></Field>
            <Field label="Pixel Meta (Facebook / Instagram)" hint="Identifiant numérique" error={e('tracking.metaPixel')}><input className="ainput" value={c.tracking.metaPixel} onChange={(x) => set((n) => { n.tracking.metaPixel = x.target.value.trim() })} /></Field>
            <Field label="Pixel TikTok" error={e('tracking.tiktokPixel')}><input className="ainput" value={c.tracking.tiktokPixel} onChange={(x) => set((n) => { n.tracking.tiktokPixel = x.target.value.trim() })} /></Field>
          </div>
          <p className="muted small" style={{ marginTop: 12 }}>Les identifiants sont contrôlés avant d’être insérés dans le site (aucun code libre n’est accepté). Ces outils déposent des cookies : selon la réglementation, un bandeau de consentement peut être nécessaire. N’utilisez GA4 <em>ou</em> GTM, pas les deux, pour éviter de compter les visites en double.</p>
        </section>
      )}

      {tab === 'robots' && (
        <div className="grid-2 grid-2--wide">
          <section className="card">
            <h2>Indexation</h2>
            <Toggle checked={c.robots.index} onChange={(v) => set((n) => { n.robots.index = v })} label="Autoriser Google à indexer le site" />
            {!c.robots.index && <p className="afield__err" role="alert" style={{ marginTop: 10 }}>Le site est invisible pour Google : <code>robots.txt</code> bloque tout et chaque page contient « noindex ». À réactiver au lancement.</p>}
            <Field label="Chemins supplémentaires à bloquer (un par ligne)" hint="Ex. /promo-privee — le back-office, l’API, le panier, la commande et le compte sont déjà bloqués" error={e('robots.disallow')}>
              <textarea className="ainput" rows={5} value={c.robots.disallow} onChange={(x) => set((n) => { n.robots.disallow = x.target.value })} />
            </Field>
          </section>
          <section className="card">
            <h2>Sitemap (sitemap.xml)</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              <Toggle checked={c.sitemap.products} onChange={(v) => set((n) => { n.sitemap.products = v })} label="Fiches produits" />
              <Toggle checked={c.sitemap.categories} onChange={(v) => set((n) => { n.sitemap.categories = v })} label="Catégories" />
              <Toggle checked={c.sitemap.brands} onChange={(v) => set((n) => { n.sitemap.brands = v })} label="Marques" />
              <Toggle checked={c.sitemap.posts} onChange={(v) => set((n) => { n.sitemap.posts = v })} label="Articles du blog" />
            </div>
            <p className="muted small" style={{ marginTop: 12 }}>Le sitemap se met à jour tout seul à chaque produit ajouté ou modifié. Après la mise en ligne, envoyez <code>{base}/sitemap.xml</code> dans Google Search Console.</p>
          </section>
        </div>
      )}
    </>
  )
}
