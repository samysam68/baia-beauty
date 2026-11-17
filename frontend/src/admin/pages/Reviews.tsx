import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { fmtDate } from '../csv'
import { Badge, DataTable, Field, PageHead, useConfirm, useToast, type Column } from '../ui'

interface Review { id: number; productId: number; productName: string; author: string; rating: number; title: string | null; comment: string; lang: string; verified: boolean; status: 'pending' | 'approved' | 'rejected'; date: string }
const TONE = { pending: 'amber', approved: 'green', rejected: 'red' } as const
const LABEL = { pending: 'À modérer', approved: 'Publié', rejected: 'Refusé' } as const

export default function ReviewsPage() {
  const toast = useToast()
  const [ask, confirmNode] = useConfirm()
  const [rows, setRows] = useState<Review[] | null>(null)
  const [status, setStatus] = useState('pending')
  const [q, setQ] = useState('')

  const load = useCallback(() => api<{ reviews: Review[] }>('GET', '/api/admin/reviews').then((r) => setRows(r.reviews)).catch(() => setRows([])), [])
  useEffect(() => { void load() }, [load])

  const counts = useMemo(() => ({ pending: 0, approved: 0, rejected: 0, ...Object.fromEntries(['pending', 'approved', 'rejected'].map((s) => [s, (rows ?? []).filter((r) => r.status === s).length])) }) as Record<string, number>, [rows])
  const list = (rows ?? []).filter((r) => (status === 'all' || r.status === status) && (!q || `${r.author} ${r.comment} ${r.productName}`.toLowerCase().includes(q.toLowerCase())))

  const setReviewStatus = async (r: Review, s: Review['status']) => {
    try {
      const res = await api<{ review: Review }>('POST', `/api/admin/reviews/${r.id}/status`, { status: s })
      setRows((x) => (x ?? []).map((y) => (y.id === r.id ? res.review : y)))
      toast(s === 'approved' ? 'Avis publié' : s === 'rejected' ? 'Avis refusé' : 'Avis remis en modération')
    } catch { /* toast global */ }
  }

  const cols: Column<Review>[] = [
    { key: 'product', label: 'Produit', sort: (r) => r.productName, render: (r) => <Link to={`/admin/products/${r.productId}`}>{r.productName}</Link> },
    { key: 'rating', label: 'Note', sort: (r) => r.rating, render: (r) => <span className="stars-inline">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span> },
    { key: 'comment', label: 'Avis', render: (r) => <div style={{ whiteSpace: 'normal', minWidth: 260, maxWidth: 420 }}>{r.title && <strong>{r.title}<br /></strong>}{r.comment}<small className="sub">{r.author} · {r.lang.toUpperCase()}{r.verified ? ' · achat vérifié' : ''}</small></div> },
    { key: 'date', label: 'Date', sort: (r) => r.date, render: (r) => fmtDate(r.date) },
    { key: 'status', label: 'Statut', sort: (r) => r.status, render: (r) => <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge> },
    { key: 'actions', label: '', align: 'right', render: (r) => (
      <span className="row-actions">
        {r.status !== 'approved' && <button className="abtn abtn--primary" onClick={() => setReviewStatus(r, 'approved')}>Publier</button>}
        {r.status !== 'rejected' && <button className="abtn" onClick={() => setReviewStatus(r, 'rejected')}>Refuser</button>}
        <button className="abtn abtn--ghost abtn--danger-text" onClick={() => ask('Supprimer définitivement cet avis ?', () => { api('DELETE', `/api/admin/reviews/${r.id}`).then(() => { setRows((x) => (x ?? []).filter((y) => y.id !== r.id)); toast('Avis supprimé') }).catch(() => undefined) })}>Supprimer</button>
      </span>) },
  ]

  return (
    <>
      <PageHead title="Avis clients" sub={`${counts.pending} à modérer · ${counts.approved} publiés · ${counts.rejected} refusés — la note moyenne des produits est calculée sur les avis publiés`} />
      <section className="card filters-bar"><div className="filters-bar__grid">
        <Field label="Statut"><select className="ainput" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">À modérer ({counts.pending})</option><option value="approved">Publiés</option><option value="rejected">Refusés</option><option value="all">Tous</option>
        </select></Field>
        <Field label="Recherche"><input className="ainput" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Produit, auteur, texte…" /></Field>
      </div></section>
      {rows === null ? <p className="muted">Chargement…</p> : <DataTable columns={cols} rows={list} rowKey={(r) => r.id} pageSize={10} empty="Aucun avis dans cette catégorie" />}
      {confirmNode}
    </>
  )
}
