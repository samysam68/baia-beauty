import { useDb } from '../../db/store'
import type { Brand, Category, HeroSlide, Post, Promo, Sample, ShippingRate, ShippingZone, Social, Subcategory, BrandNews } from '../../db/types'
import { fmtDate, fmtMoney } from '../csv'
import Crud from '../Crud'
import { Badge } from '../ui'

const yesNo = (v: boolean, on = 'Actif', off = 'Masqué') => <Badge tone={v ? 'green' : 'gray'}>{v ? on : off}</Badge>
const thumb = (src: string) => <img className="thumb" src={src} alt="" />

export function CategoriesPage() {
  return (
    <Crud<Category> title="Catégories" coll="categories" noun="Catégorie" nameOf={(c) => c.name.fr} search={(c) => `${c.key} ${c.name.fr} ${c.name.en}`}
      newLabel="+ Nouvelle catégorie"
      columns={[
        { key: 'img', label: '', width: '56px', render: (c) => thumb(c.img) },
        { key: 'name', label: 'Nom (FR / EN / AR)', sort: (c) => c.name.fr, render: (c) => <><strong>{c.name.fr}</strong><small className="sub">{c.name.en} · {c.name.ar}</small></> },
        { key: 'key', label: 'Identifiant (URL)', sort: (c) => c.key, render: (c) => <code>/c/{c.key}</code> },
        { key: 'order', label: 'Ordre', align: 'center', sort: (c) => c.order, render: (c) => c.order },
        { key: 'active', label: 'État', render: (c) => yesNo(c.active) },
      ]}
      fields={[
        { key: 'name', label: 'Nom', type: 'l3', required: true },
        { key: 'key', label: 'Identifiant (URL)', type: 'text', required: true, hint: 'Minuscules, chiffres et tirets. Ex. maquillage' },
        { key: 'order', label: 'Ordre d’affichage', type: 'number', min: 0 },
        { key: 'img', label: 'Image', type: 'image' },
        { key: 'active', label: 'Visible sur le site', type: 'checkbox' },
      ]}
      defaults={() => ({ key: '', name: { fr: '', en: '', ar: '' }, img: '', order: 99, active: true })}
      validate={(v, all, ed) => {
        const k = String(v.key ?? '')
        if (!/^[a-z0-9-]+$/.test(k)) return { key: 'Uniquement a-z, 0-9 et tirets' }
        return all.some((c) => c.key === k && c.id !== ed?.id) ? { key: 'Identifiant déjà utilisé' } : {}
      }}
      beforeDelete={(c, db) => { const n = db.products.filter((p) => p.cat === c.key).length; return n ? `Impossible : ${n} produit(s) utilisent cette catégorie.` : null }}
    />
  )
}

/** Sous-catégories : chacune est rattachée à une catégorie (ex. Crème › Peau sèche). Utilisées par le filtre et la recherche intelligente du site. */
export function SubcategoriesPage() {
  const db = useDb()
  const catName = (id: number) => db.categories.find((c) => c.id === id)?.name.fr ?? '—'
  const options = db.categories.map((c) => ({ value: c.id, label: c.name.fr }))
  return (
    <Crud<Subcategory> title="Sous-catégories" sub={`${db.subcategories.length} sous-catégorie(s) · chacune est liée à une catégorie et sert à la recherche du site`} coll="subcategories" noun="Sous-catégorie"
      nameOf={(s) => `${catName(s.categoryId)} › ${s.name.fr}`} search={(s) => `${catName(s.categoryId)} ${s.name.fr} ${s.name.en} ${s.name.ar}`}
      newLabel="+ Nouvelle sous-catégorie"
      columns={[
        { key: 'cat', label: 'Catégorie', sort: (s) => catName(s.categoryId), render: (s) => <strong>{catName(s.categoryId)}</strong> },
        { key: 'name', label: 'Sous-catégorie (FR / EN / AR)', sort: (s) => s.name.fr, render: (s) => <>{s.name.fr}<small className="sub">{s.name.en} · {s.name.ar}</small></> },
        { key: 'n', label: 'Produits', align: 'center', sort: (s) => db.products.filter((p) => p.sub === s.id).length, render: (s) => db.products.filter((p) => p.sub === s.id).length },
        { key: 'order', label: 'Ordre', align: 'center', sort: (s) => s.order, render: (s) => s.order },
        { key: 'active', label: 'État', render: (s) => yesNo(s.active) },
      ]}
      fields={[
        { key: 'categoryId', label: 'Catégorie parente', type: 'select', required: true, options, hint: 'La sous-catégorie apparaîtra dans cette catégorie' },
        { key: 'name', label: 'Nom', type: 'l3', required: true },
        { key: 'order', label: 'Ordre d’affichage', type: 'number', min: 0 },
        { key: 'active', label: 'Visible sur le site', type: 'checkbox' },
      ]}
      defaults={() => ({ categoryId: db.categories[0]?.id ?? 0, name: { fr: '', en: '', ar: '' }, order: 99, active: true })}
      validate={(v, all, ed) => {
        const fr = String((v.name as { fr?: string })?.fr ?? '').trim().toLowerCase()
        return all.some((s) => s.id !== ed?.id && s.categoryId === Number(v.categoryId) && s.name.fr.trim().toLowerCase() === fr) ? { name: 'Cette sous-catégorie existe déjà dans cette catégorie' } : {}
      }}
      beforeDelete={(s, d) => { const n = d.products.filter((p) => p.sub === s.id).length; return n ? `Impossible : ${n} produit(s) utilisent cette sous-catégorie. Changez leur sous-catégorie d'abord.` : null }}
    />
  )
}

export function BrandsPage() {
  const db = useDb()
  return (
    <Crud<Brand> title="Marques" coll="brands" noun="Marque" nameOf={(b) => b.name} search={(b) => b.name} newLabel="+ Nouvelle marque"
      columns={[
        { key: 'img', label: '', width: '90px', render: (b) => <img className="thumb thumb--wide" src={b.img} alt="" /> },
        { key: 'name', label: 'Marque', sort: (b) => b.name, render: (b) => <strong>{b.name}</strong> },
        { key: 'count', label: 'Produits', align: 'center', sort: (b) => db.products.filter((p) => p.brandId === b.id).length, render: (b) => db.products.filter((p) => p.brandId === b.id).length },
        { key: 'featured', label: 'Marque du mois', render: (b) => (b.featured ? <Badge tone="pink">★ Mise en avant</Badge> : '—') },
        { key: 'active', label: 'État', render: (b) => yesNo(b.active) },
      ]}
      fields={[
        { key: 'name', label: 'Nom de la marque', type: 'text', required: true },
        { key: 'img', label: 'Bannière / visuel', type: 'image' },
        { key: 'featured', label: 'Marque du mois (affichée sur l’accueil — une seule à la fois)', type: 'checkbox' },
        { key: 'active', label: 'Visible sur le site', type: 'checkbox' },
      ]}
      defaults={() => ({ name: '', img: '', featured: false, active: true })}
      validate={(v, all, ed) => (all.some((b) => b.name.toLowerCase() === String(v.name).trim().toLowerCase() && b.id !== ed?.id) ? { name: 'Marque déjà existante' } : {})}
      beforeDelete={(b, d) => { const n = d.products.filter((p) => p.brandId === b.id).length; return n ? `Impossible : ${n} produit(s) utilisent cette marque.` : null }}
    />
  )
}

export function SamplesPage() {
  return (
    <Crud<Sample> title="Échantillons offerts" sub="Proposés dans le panier du client" coll="samples" noun="Échantillon" nameOf={(s) => s.name} search={(s) => s.name}
      newLabel="+ Nouvel échantillon"
      columns={[
        { key: 'img', label: '', width: '56px', render: (s) => thumb(s.img) },
        { key: 'name', label: 'Nom', sort: (s) => s.name, render: (s) => <><strong>{s.name}</strong><small className="sub">{s.note}</small></> },
        { key: 'stock', label: 'Stock', align: 'center', sort: (s) => s.stock, render: (s) => s.stock },
        { key: 'active', label: 'État', render: (s) => yesNo(s.active) },
      ]}
      fields={[
        { key: 'name', label: 'Nom', type: 'text', required: true },
        { key: 'note', label: 'Description courte', type: 'text', hint: 'Ex. Eau de parfum · 1ml' },
        { key: 'stock', label: 'Stock', type: 'number', min: 0, required: true },
        { key: 'img', label: 'Image', type: 'image' },
        { key: 'active', label: 'Proposé dans le panier', type: 'checkbox' },
      ]}
      defaults={() => ({ name: '', note: '', stock: 100, img: '', active: true })}
    />
  )
}

export function PromosPage() {
  const cur = useDb().settings.currency
  return (
    <Crud<Promo> title="Codes promo" coll="promos" noun="Code promo" nameOf={(p) => p.code} search={(p) => p.code} newLabel="+ Nouveau code"
      columns={[
        { key: 'code', label: 'Code', sort: (p) => p.code, render: (p) => <code className="code">{p.code}</code> },
        { key: 'value', label: 'Remise', sort: (p) => p.value, render: (p) => (p.type === 'percent' ? `${p.value} %` : fmtMoney(p.value, cur)) },
        { key: 'min', label: 'Panier min.', align: 'right', render: (p) => (p.minOrder ? fmtMoney(p.minOrder, cur) : '—') },
        { key: 'used', label: 'Utilisations', align: 'center', sort: (p) => p.used, render: (p) => `${p.used}${p.maxUses != null ? ' / ' + p.maxUses : ''}` },
        { key: 'dates', label: 'Validité', render: (p) => (p.start || p.end ? `${p.start ? fmtDate(p.start) : '…'} → ${p.end ? fmtDate(p.end) : '…'}` : 'Illimitée') },
        { key: 'first', label: '1ère cmde', align: 'center', render: (p) => (p.firstOrderOnly ? '✓' : '—') },
        { key: 'active', label: 'État', render: (p) => yesNo(p.active) },
      ]}
      fields={[
        { key: 'code', label: 'Code', type: 'text', required: true, hint: 'Saisi par le client (majuscules)' },
        { key: 'type', label: 'Type de remise', type: 'select', options: [{ value: 'percent', label: 'Pourcentage (%)' }, { value: 'fixed', label: `Montant fixe (${cur})` }] },
        { key: 'value', label: 'Valeur', type: 'number', min: 1, required: true },
        { key: 'minOrder', label: `Panier minimum (${cur})`, type: 'number', min: 0 },
        { key: 'maxUses', label: 'Nombre max. d’utilisations', type: 'number', min: 1, hint: 'Vide = illimité' },
        { key: 'start', label: 'Début de validité', type: 'date' },
        { key: 'end', label: 'Fin de validité', type: 'date' },
        { key: 'firstOrderOnly', label: 'Réservé à la 1ère commande du client', type: 'checkbox' },
        { key: 'active', label: 'Code actif', type: 'checkbox' },
      ]}
      defaults={() => ({ code: '', type: 'percent', value: 10, minOrder: 0, used: 0, firstOrderOnly: false, active: true })}
      validate={(v, all, ed) => {
        const e: Record<string, string> = {}
        const code = String(v.code ?? '').trim().toUpperCase()
        if (!/^[A-Z0-9_-]{3,30}$/.test(code)) e.code = '3 à 30 caractères : lettres, chiffres, - ou _'
        else if (all.some((p) => p.code === code && p.id !== ed?.id)) e.code = 'Code déjà existant'
        if (v.type === 'percent' && Number(v.value) > 100) e.value = 'Maximum 100 %'
        if (v.start && v.end && String(v.start) > String(v.end)) e.end = 'La fin précède le début'
        return e
      }}
    />
  )
}

export function ShippingPage() {
  const cur = useDb().settings.currency
  const free = useDb().settings.freeShippingThreshold
  return (
    <>
      <Crud<ShippingRate> title="Livraison par wilaya" sub={`Tarif à domicile et au bureau pour chaque wilaya / gouvernorat. Livraison offerte dès ${fmtMoney(free, cur)} d’achat (Paramètres).`}
        coll="shippingRates" noun="Wilaya" newLabel="+ Ajouter une wilaya"
        nameOf={(r) => r.region}
        columns={[
          { key: 'country', label: 'Pays', sort: (r) => r.country, render: (r) => (r.country === 'DZ' ? 'Algérie' : 'Tunisie') },
          { key: 'region', label: 'Wilaya / gouvernorat', sort: (r) => r.region, render: (r) => <strong>{r.region}</strong> },
          { key: 'home', label: 'À domicile', align: 'right', sort: (r) => r.homeFee, render: (r) => fmtMoney(r.homeFee, cur) },
          { key: 'desk', label: 'Au bureau', align: 'right', sort: (r) => r.deskFee, render: (r) => fmtMoney(r.deskFee, cur) },
          { key: 'days', label: 'Délai', align: 'center', render: (r) => `${r.daysMin}–${r.daysMax} j` },
          { key: 'active', label: 'État', render: (r) => yesNo(r.active) },
        ]}
        fields={[
          { key: 'country', label: 'Pays', type: 'select', options: [{ value: 'DZ', label: 'Algérie' }, { value: 'TN', label: 'Tunisie' }] },
          { key: 'region', label: 'Wilaya / gouvernorat', type: 'text' },
          { key: 'homeFee', label: `Livraison à domicile (${cur})`, type: 'number', min: 0 },
          { key: 'deskFee', label: `Livraison au bureau (${cur})`, type: 'number', min: 0 },
          { key: 'daysMin', label: 'Délai min. (jours)', type: 'number', min: 0 },
          { key: 'daysMax', label: 'Délai max. (jours)', type: 'number', min: 0 },
          { key: 'active', label: 'Livraison active dans cette wilaya', type: 'checkbox' },
        ]}
        defaults={() => ({ country: 'DZ', region: '', homeFee: 700, deskFee: 450, daysMin: 2, daysMax: 4, active: true })}
        validate={(v, all, ed) => {
          const e: Record<string, string> = {}
          if (!String(v.region ?? '').trim()) e.region = 'Nom de la wilaya requis'
          if (Number(v.daysMin) > Number(v.daysMax)) e.daysMax = 'Le délai max. doit être ≥ au min.'
          if (all.some((r) => r.id !== ed?.id && r.country === v.country && r.region.trim().toLowerCase() === String(v.region ?? '').trim().toLowerCase())) e.region = 'Cette wilaya existe déjà'
          return e
        }}
      />
      <ShippingRules />
    </>
  )
}

function ShippingRules() {
  const cur = useDb().settings.currency
  return (
    <Crud<ShippingZone> title="Règles générales" sub="Utilisées seulement si la wilaya du client n’a pas de tarif ci-dessus" coll="shipping" noun="Zone" newLabel="+ Nouvelle zone"
      nameOf={(z) => (z.country === 'DZ' ? 'Algérie' : 'Tunisie')}
      columns={[
        { key: 'country', label: 'Pays', sort: (z) => z.country, render: (z) => <strong>{z.country === 'DZ' ? 'Algérie' : 'Tunisie'}</strong> },
        { key: 'mode', label: 'Mode', render: (z) => ({ free: 'Toujours gratuite', fixed: 'Prix fixe', free_from: 'Gratuite dès un montant' })[z.mode] },
        { key: 'fee', label: 'Frais', align: 'right', render: (z) => (z.mode === 'free' ? '—' : fmtMoney(z.fee, cur)) },
        { key: 'threshold', label: 'Gratuite dès', align: 'right', render: (z) => (z.mode === 'free_from' ? fmtMoney(z.threshold, cur) : '—') },
        { key: 'days', label: 'Délai', align: 'center', render: (z) => `${z.daysMin}–${z.daysMax} j` },
        { key: 'active', label: 'État', render: (z) => yesNo(z.active) },
      ]}
      fields={[
        { key: 'country', label: 'Pays', type: 'select', options: [{ value: 'DZ', label: 'Algérie' }, { value: 'TN', label: 'Tunisie' }] },
        { key: 'mode', label: 'Mode', type: 'select', options: [{ value: 'free', label: 'Toujours gratuite' }, { value: 'fixed', label: 'Prix fixe' }, { value: 'free_from', label: 'Gratuite à partir d’un montant' }] },
        { key: 'fee', label: `Frais de livraison (${cur})`, type: 'number', min: 0 },
        { key: 'threshold', label: `Gratuite dès (${cur})`, type: 'number', min: 0 },
        { key: 'daysMin', label: 'Délai min. (jours)', type: 'number', min: 0 },
        { key: 'daysMax', label: 'Délai max. (jours)', type: 'number', min: 0 },
        { key: 'active', label: 'Zone active', type: 'checkbox' },
      ]}
      defaults={() => ({ country: 'DZ', mode: 'free_from', fee: 600, threshold: 15000, daysMin: 2, daysMax: 4, active: true })}
      validate={(v, all, ed) => {
        const e: Record<string, string> = {}
        if (Number(v.daysMin) > Number(v.daysMax)) e.daysMax = 'Le délai max. doit être ≥ au min.'
        if (v.active && all.some((z) => z.active && z.country === v.country && z.id !== ed?.id)) e.country = 'Une zone active existe déjà pour ce pays'
        return e
      }}
    />
  )
}

export function HeroPage() {
  return (
    <Crud<HeroSlide> title="Slides de la page d’accueil" sub="Carousel d’en-tête" coll="heroSlides" noun="Slide" nameOf={(h) => h.title.fr} newLabel="+ Nouveau slide"
      columns={[
        { key: 'img', label: '', width: '110px', render: (h) => <img className="thumb thumb--wide" src={h.img} alt="" /> },
        { key: 'title', label: 'Titre', sort: (h) => h.title.fr, render: (h) => <><strong>{h.title.fr}</strong><small className="sub">→ {h.to}</small></> },
        { key: 'order', label: 'Ordre', align: 'center', sort: (h) => h.order, render: (h) => h.order },
        { key: 'active', label: 'État', render: (h) => yesNo(h.active) },
      ]}
      fields={[
        { key: 'img', label: 'Image (format large 1600×640)', type: 'image', required: true },
        { key: 'video', label: 'Vidéo de fond (optionnelle, MP4 ou WEBM — l’image sert d’affiche)', type: 'video' },
        { key: 'title', label: 'Titre', type: 'l3', required: true },
        { key: 'text', label: 'Texte', type: 'l3' },
        { key: 'cta', label: 'Texte du bouton', type: 'l3' },
        { key: 'to', label: 'Lien du bouton', type: 'text', required: true, hint: 'Ex. /c/makeup ou /new' },
        { key: 'order', label: 'Ordre', type: 'number', min: 0 },
        { key: 'active', label: 'Slide actif', type: 'checkbox' },
      ]}
      defaults={() => ({ img: '', video: '', to: '/shop', title: { fr: '', en: '', ar: '' }, text: { fr: '', en: '', ar: '' }, cta: { fr: '', en: '', ar: '' }, order: 9, active: true })}
      validate={(v) => (String(v.to ?? '').startsWith('/') || /^https?:\/\//.test(String(v.to ?? '')) ? {} : { to: 'Lien relatif (/…) ou https://…' })}
    />
  )
}

export function PostsPage() {
  return (
    <Crud<Post> title="Éditorial" sub="Articles et conseils beauté" coll="posts" noun="Article" nameOf={(p) => p.title.fr} search={(p) => p.title.fr} newLabel="+ Nouvel article"
      columns={[
        { key: 'img', label: '', width: '80px', render: (p) => <img className="thumb thumb--wide" src={p.img} alt="" /> },
        { key: 'title', label: 'Titre', sort: (p) => p.title.fr, render: (p) => <strong>{p.title.fr}</strong> },
        { key: 'category', label: 'Rubrique', render: (p) => ({ brand: 'Marque du Mois', tutorial: 'Tutoriel', trend: 'Tendance', guide: 'Guide d’achat' }[p.category] ?? p.category) },
        { key: 'date', label: 'Date', sort: (p) => p.date, render: (p) => fmtDate(p.date) },
        { key: 'published', label: 'État', render: (p) => yesNo(p.published, 'Publié', 'Brouillon') },
      ]}
      fields={[
        { key: 'category', label: 'Rubrique', type: 'select', options: [{ value: 'brand', label: 'La Marque du Mois' }, { value: 'tutorial', label: 'Tutoriels' }, { value: 'trend', label: 'Tendances' }, { value: 'guide', label: 'Guides d’achat' }] },
        { key: 'title', label: 'Titre', type: 'l3', required: true },
        { key: 'excerpt', label: 'Résumé', type: 'l3area' },
        { key: 'body', label: 'Contenu', type: 'l3area' },
        { key: 'img', label: 'Image', type: 'image' },
        { key: 'date', label: 'Date de publication', type: 'date', required: true },
        { key: 'published', label: 'Publié', type: 'checkbox' },
      ]}
      defaults={() => ({ img: '', category: 'tutorial', title: { fr: '', en: '', ar: '' }, excerpt: { fr: '', en: '', ar: '' }, body: { fr: '', en: '', ar: '' }, date: new Date().toISOString().slice(0, 10), published: true })}
    />
  )
}

/** Actualité des marques : cartes affichées sur l'accueil, juste sous « Le choix de la semaine ». */
export function BrandNewsPage() {
  const db = useDb()
  const brandName = (id: number | null) => (id ? db.brands.find((b) => b.id === id)?.name ?? '—' : '—')
  return (
    <Crud<BrandNews> title="Actualité des marques" sub="Cartes affichées sur l'accueil sous « Le choix de la semaine » (3 conseillées). Visuel carré conseillé : 1000 × 1000 px." coll="brandNews" noun="Actualité" newLabel="+ Nouvelle actualité"
      nameOf={(n) => n.title.fr || brandName(n.brandId)} search={(n) => `${n.title.fr} ${brandName(n.brandId)} ${n.text.fr}`}
      columns={[
        { key: 'img', label: '', width: '72px', render: (n) => thumb(n.img) },
        { key: 'title', label: 'Titre', sort: (n) => n.title.fr || brandName(n.brandId), render: (n) => <><strong>{n.title.fr || brandName(n.brandId)}</strong><small className="sub">{n.text.fr}</small></> },
        { key: 'brand', label: 'Marque', render: (n) => brandName(n.brandId) },
        { key: 'order', label: 'Ordre', align: 'center', sort: (n) => n.order, render: (n) => n.order },
        { key: 'active', label: 'État', render: (n) => yesNo(n.active) },
      ]}
      fields={[
        { key: 'img', label: 'Visuel (carré)', type: 'image', required: true },
        { key: 'brandId', label: 'Marque liée', type: 'select', options: [{ value: 0, label: '— Aucune —' }, ...db.brands.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name }))], hint: 'Le clic sur la carte ouvre la page de la marque (sauf si un lien est saisi)' },
        { key: 'title', label: 'Titre affiché (vide = nom de la marque liée)', type: 'l3' },
        { key: 'text', label: 'Texte', type: 'l3area' },
        { key: 'link', label: 'Lien (facultatif)', type: 'text', hint: 'Ex. /b/12 ou /p/345 ou https://… — vide = page de la marque' },
        { key: 'logo', label: 'Logo de la marque (facultatif, affiché sur le visuel)', type: 'image' },
        { key: 'order', label: 'Ordre d’affichage', type: 'number', min: 0 },
        { key: 'active', label: 'Visible sur le site', type: 'checkbox' },
      ]}
      defaults={() => ({ img: '', logo: '', brandId: 0, title: { fr: '', en: '', ar: '' }, text: { fr: '', en: '', ar: '' }, link: '', order: 99, active: true })}
      validate={(v, _all, ed) => {
        const nb = Number(v.brandId) || null
        v.brandId = nb
        // Changement de marque : le titre et le lien qui désignaient l'ancienne marque suivent la nouvelle
        if (ed && ed.brandId !== nb) {
          const old = brandName(ed.brandId).toLowerCase()
          const t = (v.title ?? { fr: '', en: '', ar: '' }) as BrandNews['title']
          const isOld = (s: string) => !s.trim() || s.trim().toLowerCase() === old
          if (isOld(t.fr)) v.title = { fr: '', en: isOld(t.en) ? '' : t.en, ar: '' } // vide = nom de la nouvelle marque
          if (String(v.link ?? '').trim() === `/b/${ed.brandId}`) v.link = ''
        }
        const l = String(v.link ?? '').trim()
        return l && !/^(\/|https?:\/\/)/i.test(l) ? { link: 'Lien relatif (/…) ou https://…' } : {}
      }}
    />
  )
}

export function SocialPage() {
  return (
    <Crud<Social> title="Réseaux sociaux" sub="Vidéos / publications TikTok & Instagram affichées sur l’accueil" coll="social" noun="Publication" nameOf={(s) => s.handle}
      newLabel="+ Nouvelle publication"
      columns={[
        { key: 'img', label: '', width: '56px', render: (s) => <img className="thumb" src={s.img} alt="" /> },
        { key: 'handle', label: 'Compte', sort: (s) => s.handle, render: (s) => <strong>{s.handle}</strong> },
        { key: 'platform', label: 'Réseau', render: (s) => (s.platform === 'instagram' ? 'Instagram' : 'TikTok') },
        { key: 'url', label: 'Lien', render: (s) => <a href={s.url} target="_blank" rel="noreferrer noopener" onClick={(e) => e.stopPropagation()}>{s.url.replace(/^https?:\/\//, '').slice(0, 30)}</a> },
        { key: 'active', label: 'État', render: (s) => yesNo(s.active) },
      ]}
      fields={[
        { key: 'platform', label: 'Réseau', type: 'select', options: [{ value: 'instagram', label: 'Instagram' }, { value: 'tiktok', label: 'TikTok' }] },
        { key: 'handle', label: 'Compte', type: 'text', required: true, hint: 'Ex. @amel.beauty' },
        { key: 'url', label: 'Lien de la publication', type: 'text', required: true },
        { key: 'img', label: 'Visuel (format vertical 9:16)', type: 'image', required: true },
        { key: 'active', label: 'Affiché sur le site', type: 'checkbox' },
      ]}
      defaults={() => ({ platform: 'instagram', handle: '', url: 'https://', img: '', active: true })}
      validate={(v) => (/^https:\/\//.test(String(v.url ?? '')) ? {} : { url: 'Le lien doit commencer par https://' })}
    />
  )
}
