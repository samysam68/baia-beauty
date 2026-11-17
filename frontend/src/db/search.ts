import type { DbState, Product } from './types'

/** Minuscules, sans accents (« Crème » = « creme »), pour comparer les mots tapés. */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** Texte de recherche d'un produit : nom, marque, SKU + catégorie et sous-catégorie dans les 3 langues. */
export function productHaystack(p: Product, db: Pick<DbState, 'brands' | 'categories' | 'subcategories'>): string {
  const brand = db.brands.find((b) => b.id === p.brandId)?.name ?? ''
  const cat = db.categories.find((c) => c.key === p.cat)
  const sub = p.sub ? db.subcategories.find((s) => s.id === p.sub) : undefined
  const l3 = (x?: { fr: string; en: string; ar: string }) => (x ? `${x.fr} ${x.en} ${x.ar}` : '')
  return norm(`${p.name} ${brand} ${p.sku} ${l3(cat?.name)} ${l3(sub?.name)}`)
}

/** Tous les mots tapés doivent se retrouver dans le texte (ordre libre). */
export const matchesWords = (hay: string, query: string) => {
  const words = norm(query).split(/\s+/).filter(Boolean)
  return words.length > 0 && words.every((w) => hay.includes(w))
}
