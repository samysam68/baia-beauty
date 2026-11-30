import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, api } from '../../api'
import { remove, upsert, useDb } from '../../db/store'
import type { L3, Product } from '../../db/types'
import { useAuth } from '../auth'
import { downloadCsv, fmtMoney } from '../csv'
import { Badge, DataTable, Field, ImageInput, PageHead, Toggle, useConfirm, useToast, type Column } from '../ui'

/* =========================== LISTE =========================== */
export function ProductsList() {
  const db = useDb()
  const nav = useNavigate()
  const toast = useToast()
  const { can } = useAuth()
  const edit = can('productsEdit')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('all')
  const [brand, setBrand] = useState('all')
  const [state, setState] = useState('all')
  const [stock, setStock] = useState('all')
  const [ask, confirmNode] = useConfirm()
  const low = db.settings.lowStockThreshold

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return db.products.filter((p) => {
      if (cat !== 'all' && p.cat !== cat) return false
      if (brand !== 'all' && String(p.brandId) !== brand) return false
      if (state === 'active' && !p.active) return false
      if (state === 'inactive' && p.active) return false
      if (stock === 'out' && p.stock > 0) return false
      if (stock === 'low' && !(p.stock > 0 && p.stock <= low)) return false
      if (stock === 'ok' && p.stock <= low) return false
      if (s && !`${p.name} ${p.sku}`.toLowerCase().includes(s)) return false
      return true
    })
  }, [db.products, q, cat, brand, state, stock, low])

  const setStockOf = async (p: Product, v: string) => {
    const n = Math.max(0, Math.floor(Number(v)))
    if (!Number.isFinite(n) || n === p.stock) return
    try { await upsert('products', { id: p.id, stock: n }, p.name); toast(`Stock de « ${p.name} » : ${n}`) } catch { /* message affiché par le toast global */ }
  }

  const cols: Column<Product>[] = [
    { key: 'img', label: '', width: '56px', render: (p) => <img className="thumb" src={p.img} alt="" /> },
    { key: 'name', label: 'Produit', sort: (p) => p.name, render: (p) => <><Link to={`/admin/products/${p.id}`} onClick={(e) => e.stopPropagation()}><strong>{p.name}</strong></Link><small className="sub">{p.sku} · {db.brands.find((b) => b.id === p.brandId)?.name}</small></> },
    { key: 'cat', label: 'Catégorie', sort: (p) => p.cat, render: (p) => db.categories.find((c) => c.key === p.cat)?.name.fr ?? p.cat },
    { key: 'price', label: 'Prix', align: 'right', sort: (p) => p.price, render: (p) => <>{fmtMoney(p.price, db.settings.currency)}{p.oldPrice ? <small className="sub"><s>{fmtMoney(p.oldPrice, db.settings.currency)}</s></small> : null}</> },
    { key: 'stock', label: 'Stock', align: 'center', sort: (p) => p.stock, render: (p) => (
      <input className="ainput stock-input" type="number" min={0} defaultValue={p.stock} key={p.id + '-' + p.stock} aria-label={`Stock ${p.name}`}
        onClick={(e) => e.stopPropagation()} onBlur={(e) => setStockOf(p, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        style={{ borderColor: p.stock === 0 ? 'var(--a-red)' : p.stock <= low ? 'var(--a-amber)' : undefined }} />
    ) },
    { key: 'sold', label: 'Vendus', align: 'right', sort: (p) => p.sold, render: (p) => p.sold },
    { key: 'views', label: 'Vues', align: 'right', sort: (p) => p.views, render: (p) => p.views },
    { key: 'active', label: 'État', sort: (p) => Number(p.active), render: (p) => (edit
      ? <span onClick={(e) => e.stopPropagation()}><Toggle checked={p.active} onChange={(v) => { upsert('products', { id: p.id, active: v }, p.name).then(() => toast(v ? 'Produit publié' : 'Produit masqué')).catch(() => undefined) }} /></span>
      : <Badge tone={p.active ? 'green' : 'gray'}>{p.active ? 'Actif' : 'Masqué'}</Badge>) },
  ]
  if (edit) cols.push({ key: 'actions', label: '', align: 'right', render: (p) => (
    <span className="row-actions" onClick={(e) => e.stopPropagation()}>
      <Link className="abtn" to={`/admin/products/${p.id}`}>Modifier</Link>
      <button className="abtn abtn--ghost" onClick={() => duplicate(p)}>Dupliquer</button>
      <button className="abtn abtn--ghost abtn--danger-text" onClick={() => ask(`Supprimer « ${p.name} » ? Les commandes existantes conservent leurs lignes.`, () => { remove('products', p.id, p.name).then(() => toast('Produit supprimé')).catch(() => undefined) })}>Supprimer</button>
    </span>) })

  const duplicate = async (p: Product) => {
    try {
    const fullP = (await api<{ product: Product }>('GET', `/api/admin/products/${p.id}`)).product
    const id = await upsert('products', { ...fullP, id: undefined, name: `${p.name} (copie)`, sku: `${p.sku}-COPIE`, active: false, sold: 0, views: 0, reviews: 0, createdAt: new Date().toISOString().slice(0, 10) }, p.name)
    toast('Produit dupliqué (masqué)'); nav(`/admin/products/${id}`)
    } catch (e) { if (e instanceof ApiError && e.errors.sku) toast("SKU de la copie déjà utilisé : supprimez l'ancienne copie", 'err') }
  }

  return (
    <>
      <PageHead title="Produits" sub={edit ? `${db.products.length} produits · le stock se modifie directement dans le tableau` : 'Consultation et mise à jour du stock'}
        actions={<>
          <button className="abtn" onClick={() => downloadCsv('produits.csv', [['SKU', 'Nom', 'Marque', 'Catégorie', 'Prix', 'Ancien prix', 'Stock', 'Vendus', 'Vues', 'Actif'],
            ...rows.map((p) => [p.sku, p.name, db.brands.find((b) => b.id === p.brandId)?.name, p.cat, p.price, p.oldPrice, p.stock, p.sold, p.views, p.active ? 'Oui' : 'Non'])])}>Exporter CSV</button>
          {edit && <Link className="abtn abtn--primary" to="/admin/products/new">+ Nouveau produit</Link>}
        </>} />
      <section className="card filters-bar"><div className="filters-bar__grid">
        <Field label="Recherche"><input className="ainput" placeholder="Nom ou SKU…" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
        <Field label="Catégorie"><select className="ainput" value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">Toutes</option>{db.categories.map((c) => <option key={c.key} value={c.key}>{c.name.fr}</option>)}</select></Field>
        <Field label="Marque"><select className="ainput" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="all">Toutes</option>{db.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <Field label="État"><select className="ainput" value={state} onChange={(e) => setState(e.target.value)}><option value="all">Tous</option><option value="active">Actifs</option><option value="inactive">Masqués</option></select></Field>
        <Field label="Stock"><select className="ainput" value={stock} onChange={(e) => setStock(e.target.value)}><option value="all">Tous</option><option value="ok">Suffisant</option><option value="low">Faible (≤ {low})</option><option value="out">Rupture</option></select></Field>
      </div></section>
      <DataTable columns={cols} rows={rows} rowKey={(p) => p.id} onRowClick={edit ? (p) => nav(`/admin/products/${p.id}`) : undefined} pageSize={12} />
      {confirmNode}
    </>
  )
}

/* =========================== FORMULAIRE =========================== */
const EMPTY_L3: L3 = { fr: '', en: '', ar: '' }
const HEX = /^#[0-9a-fA-F]{6}$/

export function ProductForm() {
  const { id } = useParams()
  const db = useDb()
  const nav = useNavigate()
  const toast = useToast()
  const [ask, confirmNode] = useConfirm()
  const existing = id === 'new' ? undefined : db.products.find((p) => p.id === Number(id))
  const [lang, setLang] = useState<'fr' | 'en' | 'ar'>('fr')
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [loaded, setLoaded] = useState(id === 'new')
  const [p, setP] = useState<Product>(() => existing ?? {
    id: 0, brandId: db.brands[0]?.id ?? 1, cat: db.categories[0]?.key ?? '', sku: `BAIA-${String(Math.max(0, ...db.products.map((x) => x.id)) + 1).padStart(4, '0')}`,
    name: '', desc: { ...EMPTY_L3 }, howTo: { ...EMPTY_L3 }, details: { ...EMPTY_L3 }, price: 0, stock: 0, active: true, isNew: false, img: '', gallery: [], video: '', metaTitle: '', metaDescription: '', shades: [], sizes: [],
    rating: 0, reviews: 0, views: 0, sold: 0, createdAt: new Date().toISOString().slice(0, 10),
  })

  // la liste du back-office est allégée : on charge ici la fiche complète (descriptions, galerie…)
  useEffect(() => {
    if (id === 'new') return
    let ok = true
    api<{ product: Product }>('GET', `/api/admin/products/${id}`).then((r) => { if (ok) { setP({ ...r.product, details: r.product.details ?? { ...EMPTY_L3 } }); setLoaded(true) } }).catch(() => undefined)
    return () => { ok = false }
  }, [id])

  if (id !== 'new' && !existing) return <div className="card"><p>Produit introuvable.</p><Link className="abtn" to="/admin/products">← Retour</Link></div>

  if (!loaded) return <p className="muted">Chargement de la fiche…</p>

  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP((x) => ({ ...x, [k]: v }))
  const setL3 = (k: 'desc' | 'howTo' | 'details', v: string) => setP((x) => ({ ...x, [k]: { ...x[k], [lang]: v } }))

  const validate = () => {
    const e: Record<string, string> = {}
    if (!p.name.trim()) e.name = 'Nom requis'
    if (!p.sku.trim()) e.sku = 'SKU requis'
    else if (db.products.some((x) => x.sku.toLowerCase() === p.sku.trim().toLowerCase() && x.id !== p.id)) e.sku = 'SKU déjà utilisé'
    if (!db.brands.some((b) => b.id === p.brandId)) e.brandId = 'Marque requise'
    if (!db.categories.some((c) => c.key === p.cat)) e.cat = 'Catégorie requise'
    if (!(p.price > 0)) e.price = 'Prix supérieur à 0'
    if (p.oldPrice != null && p.oldPrice <= p.price) e.oldPrice = "L'ancien prix doit dépasser le prix actuel"
    if (!Number.isInteger(p.stock) || p.stock < 0) e.stock = 'Stock entier ≥ 0'
    if (!p.img.trim()) e.img = 'Image principale requise'
    if (p.shades.some((s) => !s.name.trim() || !HEX.test(s.color))) e.shades = 'Chaque teinte : nom + couleur valide'
    if (p.sizes.some((s) => !s.label.trim() || !(s.price > 0))) e.sizes = 'Chaque taille : libellé + prix > 0'
    setErrs(e)
    return Object.keys(e).length === 0
  }

  const save = async () => {
    if (!validate()) { toast('Corrigez les champs en erreur', 'err'); return }
    const { id: pid, ...rest } = p
    try {
      const saved = await upsert('products', { ...(pid ? { id: pid } : {}), ...rest, name: p.name.trim(), sku: p.sku.trim(), oldPrice: p.oldPrice || undefined, badge: p.badge || undefined }, p.name)
      toast(existing ? 'Produit enregistré' : 'Produit créé'); nav(existing ? '/admin/products' : `/admin/products/${saved}`)
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) { setErrs(e.errors); toast('Corrigez les champs en erreur', 'err') }
    }
  }

  return (
    <>
      <PageHead title={existing ? `Modifier : ${existing.name}` : 'Nouveau produit'} sub={existing ? `SKU ${existing.sku} · créé le ${existing.createdAt}` : undefined}
        actions={<>
          <Link className="abtn" to="/admin/products">← Produits</Link>
          {existing && <a className="abtn" href={`/p/${existing.id}`} target="_blank" rel="noreferrer">Voir sur le site ↗</a>}
          <button className="abtn abtn--primary" onClick={save}>Enregistrer</button>
        </>} />

      <div className="grid-2 grid-2--wide">
        <div className="stack">
          <section className="card">
            <h2>Informations</h2>
            <div className="form-grid">
              <Field label="Nom du produit *" error={errs.name} className="span-2"><input className="ainput" value={p.name} onChange={(e) => set('name', e.target.value)} maxLength={190} /></Field>
              <Field label="SKU *" error={errs.sku}><input className="ainput" value={p.sku} onChange={(e) => set('sku', e.target.value)} maxLength={60} /></Field>
              <Field label="Badge"><select className="ainput" value={p.badge ?? ''} onChange={(e) => set('badge', (e.target.value || undefined) as Product['badge'])}><option value="">Aucun</option><option value="new">Nouveau</option><option value="bestSeller">Best-seller</option><option value="sale">Promo</option></select></Field>
              <Field label="Marque *" error={errs.brandId}><select className="ainput" value={p.brandId} onChange={(e) => set('brandId', Number(e.target.value))}>{db.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
              <Field label="Catégorie *" error={errs.cat}><select className="ainput" value={p.cat} onChange={(e) => setP((x) => ({ ...x, cat: e.target.value, sub: null }))}>{db.categories.map((c) => <option key={c.key} value={c.key}>{c.name.fr}</option>)}</select></Field>
              <Field label="Sous-catégorie" error={errs.sub} hint="Facultatif — aide les clientes à trouver le produit (recherche et filtres)">
                <select className="ainput" value={p.sub ?? ''} onChange={(e) => set('sub', e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Aucune</option>
                  {db.subcategories.filter((s) => s.categoryId === db.categories.find((c) => c.key === p.cat)?.id).map((s) => <option key={s.id} value={s.id}>{s.name.fr}</option>)}
                </select>
              </Field>
              <div className="span-2 btn-row"><Toggle checked={p.active} onChange={(v) => set('active', v)} label="Publié sur le site" /><Toggle checked={!!p.isNew} onChange={(v) => set('isNew', v)} label="Afficher dans « Nouveautés »" /></div>
            </div>
          </section>

          {/* Variantes : les produits avec le même code de groupe sont UN seul produit sur le site (formats d'un parfum, teintes d'un maquillage) */}
          <section className="card">
            <h2>Variantes (formats / teintes)</h2>
            <p className="muted small">Les produits qui ont le <b>même code de groupe</b> s'affichent comme un seul produit : une seule carte dans la boutique et un choix de format (ou des pastilles de teintes) sur la fiche. Chaque variante garde son prix, son stock et ses photos.</p>
            <div className="form-grid">
              <Field label="Code de groupe" error={errs.group} hint="Ex. BP_100009496 — copiez le code d'une variante existante pour rattacher ce produit. Vide = produit seul."><input className="ainput" value={p.group ?? ''} onChange={(e) => set('group', e.target.value.trim() || null)} maxLength={60} /></Field>
              <Field label="Libellé de la variante" error={errs.variant} hint="Format : « 100 ml ». Teinte : « 999 Rouge Dior »."><input className="ainput" value={p.variant ?? ''} onChange={(e) => set('variant', e.target.value)} maxLength={80} /></Field>
              <Field label="Couleur de la pastille (teintes)" error={errs.vcolor} hint="Facultatif : sinon la pastille montre la photo du produit.">
                <span className="btn-row"><input type="color" value={p.vcolor || '#b4234a'} onChange={(e) => set('vcolor', e.target.value)} aria-label="Couleur" /><input className="ainput" value={p.vcolor ?? ''} placeholder="#b4234a" onChange={(e) => set('vcolor', e.target.value.trim())} maxLength={7} />{p.vcolor && <button type="button" className="abtn abtn--ghost" onClick={() => set('vcolor', '')}>Retirer</button>}</span>
              </Field>
            </div>
            {p.group && (() => {
              const sibs = db.products.filter((x) => x.group === p.group && x.id !== p.id)
              return sibs.length > 0 ? (
                <p className="muted small">Autres variantes du groupe ({sibs.length}) : {sibs.slice(0, 12).map((x, i) => <span key={x.id}>{i > 0 && ' · '}<Link to={`/admin/products/${x.id}`}>{x.variant || x.sku}</Link></span>)}{sibs.length > 12 && ' …'}</p>
              ) : <p className="muted small">Aucune autre variante avec ce code pour l'instant.</p>
            })()}
          </section>

          <section className="card">
            <div className="row-between"><h2>Descriptions</h2>
              <div className="seg">{(['fr', 'en', 'ar'] as const).map((l) => <button key={l} className={lang === l ? 'is-on' : ''} onClick={() => setLang(l)}>{l.toUpperCase()}</button>)}</div></div>
            <Field label={`Description (${lang.toUpperCase()})`}><textarea className="ainput" rows={4} dir={lang === 'ar' ? 'rtl' : 'ltr'} value={p.desc[lang]} onChange={(e) => setL3('desc', e.target.value)} maxLength={5000} /></Field>
            <Field label={`Conseils d'utilisation (${lang.toUpperCase()})`}><textarea className="ainput" rows={3} dir={lang === 'ar' ? 'rtl' : 'ltr'} value={p.howTo[lang]} onChange={(e) => setL3('howTo', e.target.value)} maxLength={5000} /></Field>
            <Field label={`Détails : bénéfices, notes olfactives, ingrédients (${lang.toUpperCase()})`} hint="Affiché dans l'onglet « Détails » de la fiche. Une rubrique par paragraphe."><textarea className="ainput" rows={8} dir={lang === 'ar' ? 'rtl' : 'ltr'} value={p.details?.[lang] ?? ''} onChange={(e) => setL3('details', e.target.value)} maxLength={8000} /></Field>
          </section>

          <section className="card">
            <div className="row-between"><h2>Teintes</h2><button className="abtn" onClick={() => set('shades', [...p.shades, { name: '', color: '#cc8899' }])}>+ Ajouter</button></div>
            {p.shades.length === 0 && <p className="muted">Pas de teinte (produit sans variantes de couleur).</p>}
            {p.shades.map((s, i) => (
              <div className="rowform" key={i}>
                <input className="ainput" placeholder="Nom de la teinte" value={s.name} onChange={(e) => set('shades', p.shades.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} maxLength={60} />
                <input type="color" className="colorpick" value={HEX.test(s.color) ? s.color : '#cccccc'} onChange={(e) => set('shades', p.shades.map((x, k) => (k === i ? { ...x, color: e.target.value } : x)))} aria-label="Couleur" />
                <button className="abtn abtn--ghost" onClick={() => set('shades', p.shades.filter((_, k) => k !== i))} aria-label="Retirer">✕</button>
              </div>
            ))}
            {errs.shades && <p className="afield__err">{errs.shades}</p>}
          </section>

          <section className="card">
            <div className="row-between"><h2>Tailles / contenances</h2><button className="abtn" onClick={() => set('sizes', [...p.sizes, { label: '', price: p.price || 0 }])}>+ Ajouter</button></div>
            {p.sizes.length === 0 && <p className="muted">Taille unique au prix de base.</p>}
            {p.sizes.map((s, i) => (
              <div className="rowform" key={i}>
                <input className="ainput" placeholder="Ex. 50 ml" value={s.label} onChange={(e) => set('sizes', p.sizes.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} maxLength={40} />
                <input className="ainput" type="number" min={1} placeholder="Prix" value={s.price || ''} onChange={(e) => set('sizes', p.sizes.map((x, k) => (k === i ? { ...x, price: Number(e.target.value) } : x)))} />
                <button className="abtn abtn--ghost" onClick={() => set('sizes', p.sizes.filter((_, k) => k !== i))} aria-label="Retirer">✕</button>
              </div>
            ))}
            {errs.sizes && <p className="afield__err">{errs.sizes}</p>}
          </section>
        </div>

        <div className="stack">
          <section className="card">
            <h2>Prix & stock</h2>
            <div className="form-grid">
              <Field label={`Prix (${db.settings.currency}) *`} error={errs.price} hint={p.sizes.length ? 'Avec des tailles : prix « à partir de » = prix le plus bas.' : undefined}><input className="ainput" type="number" min={0} value={p.price || ''} onChange={(e) => set('price', Number(e.target.value))} /></Field>
              <Field label="Ancien prix (barré)" error={errs.oldPrice}><input className="ainput" type="number" min={0} value={p.oldPrice ?? ''} onChange={(e) => set('oldPrice', e.target.value ? Number(e.target.value) : undefined)} /></Field>
              <Field label="Stock *" error={errs.stock} hint={`Alerte sous ${db.settings.lowStockThreshold} unités`}><input className="ainput" type="number" min={0} value={p.stock} onChange={(e) => set('stock', Math.floor(Number(e.target.value)))} /></Field>
            </div>
          </section>

          <section className="card">
            <h2>Images</h2>
            <ImageInput label="Image principale *" value={p.img} onChange={(v) => set('img', v)} />
            {errs.img && <p className="afield__err">{errs.img}</p>}
            {p.gallery.map((g, i) => (
              <div key={i} className="gal"><ImageInput label={`Image ${i + 2}`} value={g} onChange={(v) => set('gallery', v ? p.gallery.map((x, k) => (k === i ? v : x)) : p.gallery.filter((_, k) => k !== i))} /></div>
            ))}
            {p.gallery.length < 8 && <button className="abtn" onClick={() => set('gallery', [...p.gallery, ''])}>+ Ajouter une image</button>}
            <label className="abtn abtn--primary" style={{ marginInlineStart: 8 }}>Importer plusieurs images…
              <input type="file" multiple hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={async (e) => {
                const files = Array.from(e.target.files ?? []).slice(0, 9); e.target.value = ''
                const urls: string[] = []
                for (const f of files) {
                  if (!/^image\/(png|jpe?g|webp|gif)$/.test(f.type) || f.size > 4e6) { toast(`${f.name} : format ou taille refusé (4 Mo max)`, 'err'); continue }
                  const fd = new FormData(); fd.append('file', f)
                  try { urls.push((await api<{ url: string }>('POST', '/api/admin/upload', fd)).url) } catch { /* toast global */ }
                }
                if (!urls.length) return
                const noMain = !p.img || p.img.includes('/brand/placeholder')
                const rest = noMain ? urls.slice(1) : urls
                if (noMain) set('img', urls[0])
                set('gallery', [...p.gallery.filter(Boolean), ...rest].slice(0, 8)); toast(`${urls.length} image(s) importée(s)`)
              }} /></label>
            <p className="muted small">Les images importées sont réduites (900 px max). En production elles seront stockées sur le serveur (dossier uploads / CDN).</p>
          </section>

          <section className="card">
            <h2>Vidéo du produit</h2>
            <ImageInput kind="video" label="Vidéo (MP4 ou WEBM)" value={p.video ?? ''} onChange={(v) => set('video', v)} />
            {errs.video && <p className="afield__err">{errs.video}</p>}
          </section>

          <section className="card">
            <h2>Référencement (SEO)</h2>
            <Field label="Titre SEO" error={errs.metaTitle} hint="Vide = « Nom – Marque | BAIA »"><input className="ainput" value={p.metaTitle ?? ''} onChange={(e) => set('metaTitle', e.target.value)} maxLength={190} /></Field>
            <p className="counter">{(p.metaTitle ?? '').length} / 60 recommandés</p>
            <Field label="Description SEO" error={errs.metaDescription} hint="Affichée dans les résultats Google (≈ 155 caractères)"><textarea className="ainput" rows={3} value={p.metaDescription ?? ''} onChange={(e) => set('metaDescription', e.target.value)} maxLength={300} /></Field>
            <p className="counter">{(p.metaDescription ?? '').length} / 155 recommandés</p>
          </section>

          {existing && (
            <section className="card">
              <h2>Statistiques</h2>
              <p className="stats-line"><span>Vendus</span><b>{existing.sold}</b></p>
              <p className="stats-line"><span>Vues</span><b>{existing.views}</b></p>
              <p className="stats-line"><span>Note</span><b>{existing.rating} ★ ({existing.reviews} avis)</b></p>
              <button className="abtn abtn--danger" onClick={() => ask(`Supprimer définitivement « ${existing.name} » ?`, () => { remove('products', existing.id, existing.name).then(() => { toast('Produit supprimé'); nav('/admin/products') }).catch(() => undefined) })}>Supprimer le produit</button>
            </section>
          )}
        </div>
      </div>
      {confirmNode}
    </>
  )
}
