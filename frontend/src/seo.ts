import { useEffect } from 'react'
import i18n from 'i18next'
import { getDb } from './db/store'
import type { Lang, SeoTplKey } from './db/types'

/** Remplace {name}, {brand}, {category}, {price}, {currency}, {site}… (même logique que le serveur). */
export function seoFmt(tpl: string, vars: Record<string, string | number | undefined>): string {
  const out = tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')).replace(/\s+/g, ' ').trim()
  return out.replace(/(\s[|–-])+\s*$/u, '').trim()
}
const curLang = (): Lang => ((['fr', 'en', 'ar'] as const).find((l) => i18n.resolvedLanguage === l) ?? 'fr')
/** Titre + description d'une page à partir des modèles du back-office (Configuration SEO). */
export function seoFor(key: SeoTplKey | 'home', vars: Record<string, string | number | undefined> = {}): { title: string; description: string } {
  const db = getDb()
  const l = curLang()
  const site = db.seo?.siteName || db.settings.shopName
  const v = { site, currency: db.settings.currency, ...vars }
  if (key === 'home') return { title: db.seo?.home.title[l] || db.settings.seoTitle || site, description: db.seo?.home.description[l] || db.settings.seoDescription }
  const t = db.seo?.templates[key]
  return { title: t ? seoFmt(t.title[l], v) : `${site}`, description: t ? seoFmt(t.description[l], v) : db.settings.seoDescription }
}

interface SeoInput {
  title: string
  description?: string
  image?: string
  type?: 'website' | 'product' | 'article'
  noindex?: boolean
  jsonLd?: object | object[]
}

function setMeta(attr: 'name' | 'property', key: string, value: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (value === null) { el?.remove(); return }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el) }
  el.setAttribute('content', value)
}

/** Met à jour <title>, meta description, Open Graph, canonical, robots et JSON-LD à chaque changement de page (navigation côté client). */
export function useSeo({ title, description, image, type = 'website', noindex = false, jsonLd }: SeoInput) {
  const ld = jsonLd ? JSON.stringify(jsonLd) : ''
  useEffect(() => {
    document.title = title
    const abs = (u?: string) => (u ? (/^https?:/i.test(u) ? u : location.origin + u) : null)
    const url = location.origin + location.pathname
    setMeta('name', 'description', description ?? null)
    const siteIndexed = getDb().seo?.index !== false
    setMeta('name', 'robots', noindex || !siteIndexed ? 'noindex,nofollow' : 'index,follow,max-image-preview:large')
    const kw = getDb().seo?.keywords[curLang()]?.join(', ')
    setMeta('name', 'keywords', kw || null)
    setMeta('property', 'og:site_name', getDb().seo?.siteName ?? null)
    setMeta('property', 'og:title', title)
    setMeta('property', 'og:description', description ?? null)
    setMeta('property', 'og:type', type)
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:image', abs(image))
    setMeta('name', 'twitter:card', image ? 'summary_large_image' : 'summary')
    setMeta('name', 'twitter:title', title)
    setMeta('name', 'twitter:description', description ?? null)
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!link) { link = document.createElement('link'); link.rel = 'canonical'; document.head.appendChild(link) }
    link.href = url
    document.head.querySelectorAll('script[data-seo-ld]').forEach((s) => s.remove())
    if (ld) {
      const s = document.createElement('script')
      s.type = 'application/ld+json'
      s.setAttribute('data-seo-ld', '1')
      s.textContent = ld.replace(/</g, '\\u003c')
      document.head.appendChild(s)
    }
    return () => { document.head.querySelectorAll('script[data-seo-ld]').forEach((s) => s.remove()) }
  }, [title, description, image, type, noindex, ld])
}
