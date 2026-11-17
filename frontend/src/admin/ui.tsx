import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from '../api'
import { STATUS_LABEL } from '../db/logic'

/* ---------- Toasts ---------- */
const ToastCtx = createContext<(msg: string, kind?: 'ok' | 'err') => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string; kind: 'ok' | 'err' }[]>([])
  const push = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, msg, kind }])
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3500)
  }, [])
  useEffect(() => {
    const on = (e: Event) => { const err = (e as CustomEvent<{ status: number; message: string }>).detail; if (err.status !== 401 && err.status !== 422) push(err.message, 'err') }
    window.addEventListener('baia:api-error', on)
    return () => window.removeEventListener('baia:api-error', on)
  }, [push])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((i) => <div key={i.id} className={`toast toast--${i.kind}`}>{i.msg}</div>)}
      </div>
    </ToastCtx.Provider>
  )
}

/* ---------- Modal & confirmation ---------- */
export function Modal({ title, onClose, children, wide = false, footer }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="amodal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`amodal__box${wide ? ' amodal__box--wide' : ''}`}>
        <header className="amodal__head"><h2>{title}</h2><button className="abtn abtn--ghost" onClick={onClose} aria-label="Fermer">✕</button></header>
        <div className="amodal__body">{children}</div>
        {footer && <footer className="amodal__foot">{footer}</footer>}
      </div>
    </div>
  )
}

export function useConfirm() {
  const [state, setState] = useState<{ msg: string; danger: boolean; yes: () => void } | null>(null)
  const ask = useCallback((msg: string, yes: () => void, danger = true) => setState({ msg, yes, danger }), [])
  const node = state && (
    <Modal title="Confirmation" onClose={() => setState(null)}
      footer={<>
        <button className="abtn" onClick={() => setState(null)}>Annuler</button>
        <button className={`abtn ${state.danger ? 'abtn--danger' : 'abtn--primary'}`} onClick={() => { state.yes(); setState(null) }}>Confirmer</button>
      </>}>
      <p>{state.msg}</p>
    </Modal>
  )
  return [ask, node] as const
}

/* ---------- Petits éléments ---------- */
export function StatusBadge({ status }: { status: string }) {
  return <span className={`status status--${status}`}>{STATUS_LABEL[status] ?? status}</span>
}
export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: 'gray' | 'green' | 'red' | 'blue' | 'amber' | 'pink' }) {
  return <span className={`abadge abadge--${tone}`}>{children}</span>
}
export function PageHead({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="phead">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {actions && <div className="phead__actions">{actions}</div>}
    </div>
  )
}
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <label className="atoggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="atoggle__track" aria-hidden="true" />
      {label && <span>{label}</span>}
    </label>
  )
}
export function Field({ label, error, hint, children, className = '' }: { label: string; error?: string | null; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`afield ${className}`}>
      <span className="afield__label">{label}</span>
      {children}
      {hint && !error && <small>{hint}</small>}
      {error && <small className="afield__err" role="alert">{error}</small>}
    </label>
  )
}

/* ---------- Tableau : tri + pagination ---------- */
export interface Column<T> {
  key: string
  label: string
  render?: (row: T) => ReactNode
  sort?: (row: T) => string | number
  align?: 'right' | 'center'
  width?: string
}

export function DataTable<T>({ columns, rows, rowKey, onRowClick, pageSize = 15, empty = 'Aucun résultat', selection }: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (r: T) => string | number
  onRowClick?: (r: T) => void
  pageSize?: number
  empty?: string
  selection?: { selected: Set<string | number>; onChange: (s: Set<string | number>) => void }
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null)
  const [page, setPage] = useState(1)
  useEffect(() => setPage(1), [rows.length])

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort?.key)
    if (!col?.sort || !sort) return rows
    const f = col.sort
    return [...rows].sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir })
  }, [rows, sort, columns])

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize))
  const cur = Math.min(page, pages)
  const view = sorted.slice((cur - 1) * pageSize, cur * pageSize)
  const allOn = view.length > 0 && selection && view.every((r) => selection.selected.has(rowKey(r)))

  return (
    <div className="dtable">
      <div className="dtable__wrap">
        <table>
          <thead>
            <tr>
              {selection && (
                <th className="dtable__chk"><input type="checkbox" aria-label="Tout sélectionner" checked={!!allOn}
                  onChange={(e) => { const s = new Set(selection.selected); view.forEach((r) => (e.target.checked ? s.add(rowKey(r)) : s.delete(rowKey(r)))); selection.onChange(s) }} /></th>
              )}
              {columns.map((c) => (
                <th key={c.key} style={{ width: c.width, textAlign: c.align }} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                  {c.sort ? (
                    <button className="dtable__sort" onClick={() => setSort((s) => (s?.key === c.key ? (s.dir === 1 ? { key: c.key, dir: -1 } : null) : { key: c.key, dir: 1 }))}>
                      {c.label} <span aria-hidden="true">{sort?.key === c.key ? (sort.dir === 1 ? '▲' : '▼') : '↕'}</span>
                    </button>
                  ) : c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.length === 0 && <tr><td colSpan={columns.length + (selection ? 1 : 0)} className="dtable__empty">{empty}</td></tr>}
            {view.map((r) => (
              <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'is-click' : ''}>
                {selection && (
                  <td className="dtable__chk" onClick={(e) => e.stopPropagation()}>
                    <input type="checkbox" aria-label="Sélectionner" checked={selection.selected.has(rowKey(r))}
                      onChange={(e) => { const s = new Set(selection.selected); e.target.checked ? s.add(rowKey(r)) : s.delete(rowKey(r)); selection.onChange(s) }} />
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.key} style={{ textAlign: c.align }}>{c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? '')}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dtable__foot">
        <span>{sorted.length} résultat{sorted.length > 1 ? 's' : ''}</span>
        {pages > 1 && (
          <div className="dtable__pager">
            <button className="abtn" disabled={cur === 1} onClick={() => setPage(cur - 1)}>‹</button>
            <span>Page {cur} / {pages}</span>
            <button className="abtn" disabled={cur === pages} onClick={() => setPage(cur + 1)}>›</button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Image ou vidéo : URL ou fichier envoyé au serveur (stocké dans /uploads ; images JPG/PNG/WEBP/GIF 4 Mo, vidéos MP4/WEBM 40 Mo). */
export function ImageInput({ value, onChange, label = 'Image', kind = 'image' }: { value: string; onChange: (v: string) => void; label?: string; kind?: 'image' | 'video' }) {
  const toast = useToast()
  const isVideo = kind === 'video'
  const onFile = async (file?: File) => {
    if (!file) return
    const okType = isVideo ? /^video\/(mp4|webm)$/.test(file.type) : /^image\/(png|jpe?g|webp|gif)$/.test(file.type)
    if (!okType) return toast(isVideo ? 'Format non supporté (MP4 ou WEBM).' : 'Format non supporté (JPG, PNG, WEBP, GIF).', 'err')
    if (file.size > (isVideo ? 40e6 : 4e6)) return toast(isVideo ? 'Vidéo trop lourde (40 Mo max).' : 'Image trop lourde (4 Mo max).', 'err')
    const fd = new FormData()
    fd.append('file', file)
    try {
      const r = await api<{ url: string }>('POST', '/api/admin/upload', fd)
      onChange(r.url); toast(isVideo ? 'Vidéo importée' : 'Image importée')
    } catch { /* toast global */ }
  }
  return (
    <div className="aimg">
      <div className="aimg__prev">{value ? (isVideo ? <video src={value} muted playsInline preload="metadata" /> : <img src={value} alt="" />) : <span>{isVideo ? 'Aucune vidéo' : 'Aucune image'}</span>}</div>
      <div className="aimg__ctrl">
        <span className="afield__label">{label}</span>
        <input className="ainput" value={value} placeholder={isVideo ? '/uploads/… , /video/… ou https://…' : '/uploads/… , /img/p01.svg ou https://…'} onChange={(e) => onChange(e.target.value)} />
        <div className="aimg__btns">
          <label className="abtn">{isVideo ? 'Importer une vidéo' : 'Importer un fichier'}<input type="file" accept={isVideo ? 'video/mp4,video/webm' : 'image/png,image/jpeg,image/webp,image/gif'} hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} /></label>
          {value && <button type="button" className="abtn abtn--ghost" onClick={() => onChange('')}>Retirer</button>}
        </div>
      </div>
    </div>
  )
}
