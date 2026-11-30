import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Icon from './Icon'
import { useDb } from '../db/store'
import { matchesWords, norm, productHaystack } from '../db/search'
import { baseName, collapseGroups } from '../db/variants'
import { useLang, useMoney } from '../hooks/useMoney'
import './SearchBox.css'

/** Barre de recherche intelligente en temps réel : suggestions dès la première lettre (catégories, sous-catégories, marques, produits), sans cliquer sur « OK ». */
export default function SearchBox() {
  const { t } = useTranslation()
  const { tr } = useLang()
  const money = useMoney()
  const db = useDb()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(-1)
  const [dq, setDq] = useState('')
  const box = useRef<HTMLFormElement>(null)
  const id = useId()

  // petite temporisation pour ne pas recalculer à chaque frappe
  useEffect(() => { const x = setTimeout(() => setDq(q), 120); return () => clearTimeout(x) }, [q])

  // sur la page de résultats, l'adresse suit la saisie en direct
  useEffect(() => {
    if (pathname === '/search' && dq.trim().length >= 1) navigate(`/search?q=${encodeURIComponent(dq.trim())}`, { replace: true })
  }, [dq]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [])
  useEffect(() => { setOpen(false); setHi(-1) }, [pathname])

  // le texte cherché contient aussi la catégorie et la sous-catégorie : « crème peau sèche » trouve les produits concernés
  const index = useMemo(() => db.products.filter((p) => p.active).map((p) => ({ p, hay: productHaystack(p, db) })), [db.products, db.brands, db.categories, db.subcategories]) // eslint-disable-line react-hooks/exhaustive-deps

  const res = useMemo(() => {
    const n = norm(dq)
    if (n.length < 1) return { products: [], brands: [], cats: [], subs: [], total: 0 }
    const scored: { p: (typeof index)[number]['p']; s: number }[] = []
    for (const it of index) {
      if (!matchesWords(it.hay, dq)) continue
      const name = norm(it.p.name)
      scored.push({ p: it.p, s: (name.startsWith(n) ? 0 : name.includes(n) ? 1 : 2) * 1000 - it.p.sold })
    }
    scored.sort((a, b) => a.s - b.s)
    const uniq = collapseGroups(scored.map((x) => x.p)) // une suggestion par produit (pas une par format / teinte)
    return {
      products: uniq.slice(0, 6),
      brands: db.brands.filter((b) => b.active && norm(b.name).includes(n)).slice(0, 3),
      cats: db.categories.filter((c) => c.active && norm(`${c.name.fr} ${c.name.en} ${c.name.ar}`).includes(n)).slice(0, 2),
      // sous-catégories : par leur nom ou par celui de leur catégorie (« peau sèche », « crème sèche »…)
      subs: db.subcategories.flatMap((s) => {
        const c = db.categories.find((x) => x.id === s.categoryId)
        if (!s.active || !c || !c.active) return []
        return matchesWords(norm(`${c.name.fr} ${c.name.en} ${c.name.ar} ${s.name.fr} ${s.name.en} ${s.name.ar}`), dq) ? [{ s, c }] : []
      }).slice(0, 4),
      total: uniq.length,
    }
  }, [dq, index, db.brands, db.categories, db.subcategories])

  type Opt = { key: string; to: string }
  const options: Opt[] = [
    ...res.cats.map((c) => ({ key: `c${c.id}`, to: `/c/${c.key}` })),
    ...res.subs.map(({ s, c }) => ({ key: `s${s.id}`, to: `/c/${c.key}?sub=${s.key}` })),
    ...res.brands.map((b) => ({ key: `b${b.id}`, to: `/b/${b.id}` })),
    ...res.products.map((p) => ({ key: `p${p.id}`, to: `/p/${p.id}` })),
  ]
  const showPanel = open && q.trim().length >= 1

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (hi >= 0 && options[hi]) { navigate(options[hi].to); setOpen(false); return }
    if (q.trim()) { navigate(`/search?q=${encodeURIComponent(q.trim())}`); setOpen(false) }
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => (h + 1) % Math.max(1, options.length)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => (h <= 0 ? options.length - 1 : h - 1)) }
    else if (e.key === 'Escape') { setOpen(false); setHi(-1) }
  }
  const idx = (k: string) => options.findIndex((o) => o.key === k)

  return (
    <form className="search" onSubmit={submit} role="search" ref={box}>
      <Icon name="search" size={18} />
      <input
        value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(-1) }} onFocus={() => setOpen(true)} onKeyDown={onKey}
        placeholder={t('header.search')} aria-label={t('common.search')} autoComplete="off"
        role="combobox" aria-expanded={showPanel} aria-controls={`${id}-list`} aria-autocomplete="list"
      />
      {q && <button type="button" className="search__clear" aria-label={t('common.close')} onClick={() => { setQ(''); setDq(''); setOpen(false) }}><Icon name="close" size={16} /></button>}
      {showPanel && (
        <div className="search__panel" id={`${id}-list`} role="listbox">
          {options.length === 0 && <p className="search__empty">{t('search.none', { q: q.trim() })}</p>}
          {res.cats.length > 0 && <p className="search__h">{t('search.categories')}</p>}
          {res.cats.map((c) => <Link key={c.id} to={`/c/${c.key}`} role="option" aria-selected={hi === idx(`c${c.id}`)} className={`search__row${hi === idx(`c${c.id}`) ? ' is-hi' : ''}`}><span className="search__name">{tr(c.name)}</span></Link>)}
          {res.subs.length > 0 && <p className="search__h">{t('search.subcategories')}</p>}
          {res.subs.map(({ s, c }) => <Link key={s.id} to={`/c/${c.key}?sub=${s.key}`} role="option" aria-selected={hi === idx(`s${s.id}`)} className={`search__row${hi === idx(`s${s.id}`) ? ' is-hi' : ''}`}><span className="search__name">{tr(c.name)} › {tr(s.name)}</span></Link>)}
          {res.brands.length > 0 && <p className="search__h">{t('search.brands')}</p>}
          {res.brands.map((b) => <Link key={b.id} to={`/b/${b.id}`} role="option" aria-selected={hi === idx(`b${b.id}`)} className={`search__row${hi === idx(`b${b.id}`) ? ' is-hi' : ''}`}><span className="search__name">{b.name}</span></Link>)}
          {res.products.length > 0 && <p className="search__h">{t('search.products')}</p>}
          {res.products.map((p) => (
            <Link key={p.id} to={`/p/${p.id}`} role="option" aria-selected={hi === idx(`p${p.id}`)} className={`search__row${hi === idx(`p${p.id}`) ? ' is-hi' : ''}`}>
              <img src={p.img} alt="" loading="lazy" />
              <span className="search__name">{p.group ? baseName(p.name) : p.name}<small>{db.brands.find((b) => b.id === p.brandId)?.name}</small></span>
              <strong>{money(p.price)}</strong>
            </Link>
          ))}
          {res.total > 0 && <Link to={`/search?q=${encodeURIComponent(q.trim())}`} className="search__all">{t('search.all', { count: res.total })}</Link>}
        </div>
      )}
    </form>
  )
}
