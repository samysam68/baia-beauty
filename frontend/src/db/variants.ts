import type { Product } from './types'

/*
 * Variantes d'un même produit (demande client : regrouper les formats d'un parfum et les teintes d'un maquillage).
 * Les produits qui partagent le même `group` sont UN seul produit pour la cliente : une seule carte dans les listes,
 * et un sélecteur (formats) ou des pastilles (teintes) sur la fiche. Chaque variante reste un produit à part
 * (prix, stock, photos, panier), ce qui ne change rien aux commandes ni à la gestion du stock.
 */

const SIZE_END = /\s*[-–]?\s*(\d+(?:[.,]\d+)?)\s*(ml|g|cl|oz|kg|l)\s*$/i
const SIZE_ONLY = /^\s*(\d+(?:[.,]\d+)?)\s*(ml|g|cl|oz|kg|l)\s*$/i
const REF = /\s*\(r[ée]f\.?\s*([^)]*)\)\s*$/i

export type VariantKind = 'format' | 'shade'

/** Nom commun du groupe : sans le volume final ni la référence (« Eau Sauvage - Eau de toilette »). */
export const baseName = (name: string) => name.replace(REF, '').replace(SIZE_END, '').replace(/\s*[-–]\s*$/, '').trim() || name

/** Volume en ml/g pour trier les formats (100 ml après 50 ml). */
const volume = (label: string) => {
  const m = label.match(SIZE_ONLY)
  return m ? parseFloat(m[1].replace(',', '.')) * (/kg|l$/i.test(m[2]) ? 1000 : m[2].toLowerCase() === 'cl' ? 10 : 1) : Infinity
}

/** Index « code de groupe → variantes actives », recalculé seulement quand la liste des produits change. */
const cache = new WeakMap<Product[], Map<string, Product[]>>()
export function groupIndex(all: Product[]): Map<string, Product[]> {
  let idx = cache.get(all)
  if (idx) return idx
  idx = new Map()
  for (const p of all) {
    if (!p.group || !p.active) continue
    const list = idx.get(p.group)
    if (list) list.push(p); else idx.set(p.group, [p])
  }
  for (const list of idx.values()) {
    const kind = kindOf(list)
    list.sort(kind === 'format' ? (a, b) => volume(a.variant ?? '') - volume(b.variant ?? '') || a.price - b.price : (a, b) => (a.variant || a.name).localeCompare(b.variant || b.name, 'fr', { numeric: true }))
  }
  cache.set(all, idx)
  return idx
}

/** Toutes les variantes du produit (lui compris), triées ; [p] s'il n'a pas de groupe. */
export function siblingsOf(p: Product, all: Product[]): Product[] {
  if (!p.group) return [p]
  return groupIndex(all).get(p.group) ?? [p]
}

/** Formats si chaque libellé est un volume (« 100 ml »), sinon teintes. */
export function kindOf(list: Product[]): VariantKind {
  return list.length > 0 && list.every((x) => SIZE_ONLY.test(x.variant ?? '')) ? 'format' : 'shade'
}

/** Libellé affiché : celui saisi (« 100 ml », « 999 Rouge »), sinon la référence du nom, sinon un numéro. */
export function variantLabel(p: Product, index = 0): string {
  if (p.variant) return p.variant
  const ref = p.name.match(REF)?.[1]?.trim()
  return ref ? `Réf. ${ref}` : `${index + 1}`
}

/** Liste « une carte par produit » : garde la 1re variante de chaque groupe (l'ordre de tri est conservé). */
export function collapseGroups(list: Product[]): Product[] {
  const seen = new Set<string>()
  const out: Product[] = []
  for (const p of list) {
    if (p.group) {
      if (seen.has(p.group)) continue
      seen.add(p.group)
    }
    out.push(p)
  }
  return out
}
