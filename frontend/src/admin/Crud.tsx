import { useMemo, useState, type ReactNode } from 'react'
import { ApiError } from '../api'
import { remove, upsert, useDb } from '../db/store'
import type { CollKey, DbState } from '../db/types'
import { DataTable, Field, ImageInput, Modal, PageHead, Toggle, useConfirm, useToast, type Column } from './ui'

export interface FieldDef {
  key: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'select' | 'checkbox' | 'date' | 'image' | 'video' | 'l3' | 'l3area' | 'email'
  options?: { value: string | number; label: string }[]
  required?: boolean
  hint?: string
  span?: boolean
  min?: number
  maxLength?: number
}

type Values = Record<string, unknown>

interface Props<T extends { id: number }> {
  title: string
  sub?: string
  coll: CollKey
  columns: Column<T>[]
  fields: FieldDef[]
  defaults: () => Values
  nameOf: (r: T) => string
  search?: (r: T) => string
  validate?: (v: Values, all: T[], editing: T | null) => Partial<Record<string, string>>
  beforeDelete?: (r: T, db: DbState) => string | null
  afterSave?: (v: Values, id: number, db: DbState) => void
  toolbar?: ReactNode
  filters?: ReactNode
  rows?: (all: T[]) => T[]
  canEdit?: boolean
  newLabel?: string
  noun?: string
}

const L3_LANGS = [['fr', 'Français'], ['en', 'English'], ['ar', 'العربية']] as const

export default function Crud<T extends { id: number }>(p: Props<T>) {
  const db = useDb()
  const toast = useToast()
  const [ask, confirmNode] = useConfirm()
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<T | null>(null)
  const [draft, setDraft] = useState<Values | null>(null)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const canEdit = p.canEdit ?? true
  const all = db[p.coll] as unknown as T[]

  const rows = useMemo(() => {
    let r = p.rows ? p.rows(all) : all
    const s = q.trim().toLowerCase()
    if (s && p.search) r = r.filter((x) => p.search!(x).toLowerCase().includes(s))
    return r
  }, [all, q, p])

  const open = (row: T | null) => { setEditing(row); setDraft(row ? JSON.parse(JSON.stringify(row)) : p.defaults()); setErrs({}) }
  const close = () => { setDraft(null); setEditing(null) }
  const set = (k: string, v: unknown) => setDraft((d) => ({ ...(d as Values), [k]: v }))

  const save = async () => {
    if (!draft) return
    const e: Record<string, string> = {}
    for (const f of p.fields) {
      const v = draft[f.key]
      if (f.required) {
        if (f.type === 'l3' || f.type === 'l3area') { if (!String((v as Record<string, string>)?.fr ?? '').trim()) e[f.key] = 'Le français est requis' }
        else if (f.type !== 'checkbox' && (v === undefined || v === null || String(v).trim() === '')) e[f.key] = 'Champ requis'
      }
      if (f.type === 'number' && v !== undefined && v !== '' && (Number.isNaN(Number(v)) || (f.min != null && Number(v) < f.min))) e[f.key] = `Nombre ≥ ${f.min ?? 0} requis`
      if (f.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v))) e[f.key] = 'E-mail invalide'
    }
    Object.assign(e, p.validate?.(draft, all, editing) ?? {})
    setErrs(e)
    if (Object.keys(e).length) return
    const clean: Values = {}
    for (const f of p.fields) {
      const v = draft[f.key]
      clean[f.key] = f.type === 'number' ? (v === '' || v === undefined ? undefined : Number(v)) : typeof v === 'string' ? v.trim() : v
    }
    try {
      const id = await upsert(p.coll, { ...draft, ...clean, ...(editing ? { id: editing.id } : { id: undefined }) }, String(clean.name ?? clean.code ?? clean.email ?? clean.handle ?? clean.key ?? ''))
      p.afterSave?.({ ...draft, ...clean }, id, db)
      toast(editing ? 'Modifications enregistrées' : `${p.noun ?? 'Élément'} créé`)
      close()
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) setErrs(e.errors)
      else toast(e instanceof ApiError ? e.message : 'Erreur réseau', 'err')
    }
  }

  const del = (r: T) => {
    const block = p.beforeDelete?.(r, db)
    if (block) { toast(block, 'err'); return }
    ask(`Supprimer « ${p.nameOf(r)} » ? Cette action est irréversible.`, async () => { try { await remove(p.coll, r.id, p.nameOf(r)); toast('Supprimé') } catch (e) { toast(e instanceof ApiError ? e.message : 'Erreur réseau', 'err') } })
  }

  const cols: Column<T>[] = canEdit ? [...p.columns, {
    key: '__actions', label: '', align: 'right', render: (r) => (
      <span className="row-actions" onClick={(e) => e.stopPropagation()}>
        <button className="abtn" onClick={() => open(r)}>Modifier</button>
        <button className="abtn abtn--ghost abtn--danger-text" onClick={() => del(r)}>Supprimer</button>
      </span>),
  }] : p.columns

  return (
    <>
      <PageHead title={p.title} sub={p.sub ?? `${all.length} élément${all.length > 1 ? 's' : ''}`}
        actions={<>{p.toolbar}{canEdit && <button className="abtn abtn--primary" onClick={() => open(null)}>{p.newLabel ?? '+ Ajouter'}</button>}</>} />
      {(p.search || p.filters) && (
        <section className="card filters-bar"><div className="filters-bar__grid">
          {p.search && <Field label="Recherche"><input className="ainput" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…" /></Field>}
          {p.filters}
        </div></section>
      )}
      <DataTable columns={cols} rows={rows} rowKey={(r) => r.id} onRowClick={canEdit ? open : undefined} pageSize={12} />

      {draft && (
        <Modal title={editing ? `Modifier : ${p.nameOf(editing)}` : p.newLabel?.replace('+ ', '') ?? 'Ajouter'} onClose={close} wide
          footer={<><button className="abtn" onClick={close}>Annuler</button><button className="abtn abtn--primary" onClick={save}>Enregistrer</button></>}>
          <div className="form-grid">
            {p.fields.map((f) => {
              const v = draft[f.key]
              const err = errs[f.key]
              const cls = f.span || f.type === 'l3' || f.type === 'l3area' || f.type === 'textarea' || f.type === 'image' || f.type === 'video' ? 'span-2' : ''
              if (f.type === 'checkbox') return <div key={f.key} className={`span-2 ${cls}`}><Toggle checked={!!v} onChange={(x) => set(f.key, x)} label={f.label} /></div>
              if (f.type === 'image' || f.type === 'video') return <div key={f.key} className="span-2"><ImageInput kind={f.type} label={f.label} value={String(v ?? '')} onChange={(x) => set(f.key, x)} />{err && <small className="afield__err">{err}</small>}</div>
              if (f.type === 'l3' || f.type === 'l3area') {
                const val = (v ?? { fr: '', en: '', ar: '' }) as Record<string, string>
                return (
                  <fieldset key={f.key} className="span-2 l3">
                    <legend>{f.label}{f.required ? ' *' : ''}</legend>
                    {L3_LANGS.map(([l, name]) => (
                      <Field key={l} label={name}>
                        {f.type === 'l3area'
                          ? <textarea className="ainput" rows={3} dir={l === 'ar' ? 'rtl' : 'ltr'} value={val[l] ?? ''} onChange={(e) => set(f.key, { ...val, [l]: e.target.value })} />
                          : <input className="ainput" dir={l === 'ar' ? 'rtl' : 'ltr'} value={val[l] ?? ''} onChange={(e) => set(f.key, { ...val, [l]: e.target.value })} maxLength={f.maxLength ?? 190} />}
                      </Field>
                    ))}
                    {err && <small className="afield__err">{err}</small>}
                  </fieldset>
                )
              }
              return (
                <Field key={f.key} label={`${f.label}${f.required ? ' *' : ''}`} error={err} hint={f.hint} className={cls}>
                  {f.type === 'textarea' ? <textarea className="ainput" rows={3} value={String(v ?? '')} onChange={(e) => set(f.key, e.target.value)} maxLength={f.maxLength ?? 2000} />
                    : f.type === 'select' ? (
                      <select className="ainput" value={String(v ?? '')} onChange={(e) => set(f.key, typeof f.options?.[0]?.value === 'number' ? Number(e.target.value) : e.target.value)}>
                        {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : (
                      <input className="ainput" type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : 'text'} min={f.min}
                        value={v === undefined || v === null ? '' : String(v)} onChange={(e) => set(f.key, e.target.value)} maxLength={f.maxLength ?? 190} />
                    )}
                </Field>
              )
            })}
          </div>
        </Modal>
      )}
      {confirmNode}
    </>
  )
}
