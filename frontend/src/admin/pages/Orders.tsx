import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import OrderDoc from '../../components/OrderDoc'
import { evalPromo, shippingFor, STATUS_FLOW, STATUS_LABEL, lineUnitPrice } from '../../db/logic'
import { deleteOrder, placeOrder, setOrderPaid, setOrderStatus, updateOrder, useDb } from '../../db/store'
import { REGIONS } from '../../data/mock'
import type { Country, Order, OrderStatus } from '../../db/types'
import { useAuth } from '../auth'
import { downloadCsv, fmtDateTime, fmtMoney } from '../csv'
import { DataTable, Field, Modal, PageHead, StatusBadge, useConfirm, useToast, type Column } from '../ui'

const ALL_STATUS = Object.keys(STATUS_LABEL) as OrderStatus[]
const nextStatus = (s: OrderStatus): OrderStatus | null => { const i = STATUS_FLOW.indexOf(s as (typeof STATUS_FLOW)[number]); return i >= 0 && i < STATUS_FLOW.length - 1 ? STATUS_FLOW[i + 1] : null }

/* =========================== LISTE =========================== */
export function OrdersList() {
  const db = useDb()
  const nav = useNavigate()
  const toast = useToast()
  const { can } = useAuth()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [country, setCountry] = useState('all')
  const [paid, setPaid] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sel, setSel] = useState<Set<string | number>>(new Set())
  const [ask, confirmNode] = useConfirm()

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return db.orders.filter((o) => {
      if (status !== 'all' && o.status !== status) return false
      if (country !== 'all' && o.country !== country) return false
      if (paid !== 'all' && String(o.paid) !== paid) return false
      const d = o.date.slice(0, 10)
      if (from && d < from) return false
      if (to && d > to) return false
      if (s && !`${o.number} ${o.customer} ${o.phone} ${o.email ?? ''} ${o.region}`.toLowerCase().includes(s)) return false
      return true
    }).sort((a, b) => b.date.localeCompare(a.date))
  }, [db.orders, q, status, country, paid, from, to])

  const cols: Column<Order>[] = [
    { key: 'number', label: 'N°', sort: (o) => o.id, render: (o) => <strong>{o.number}</strong> },
    { key: 'date', label: 'Date', sort: (o) => o.date, render: (o) => fmtDateTime(o.date) },
    { key: 'customer', label: 'Client', sort: (o) => o.customer, render: (o) => <>{o.customer}<small className="sub">{o.phone}</small></> },
    { key: 'region', label: 'Destination', sort: (o) => o.region, render: (o) => `${o.region} (${o.country}) · ${o.deliveryType === 'desk' ? 'bureau' : 'domicile'}` },
    { key: 'items', label: 'Art.', align: 'center', sort: (o) => o.items.reduce((s, i) => s + i.qty, 0), render: (o) => o.items.reduce((s, i) => s + i.qty, 0) },
    { key: 'total', label: 'Total', align: 'right', sort: (o) => o.total, render: (o) => fmtMoney(o.total, db.settings.currency) },
    { key: 'paid', label: 'Encaissé', align: 'center', sort: (o) => Number(o.paid), render: (o) => (o.paid ? '✓' : '—') },
    { key: 'status', label: 'Statut', sort: (o) => o.status, render: (o) => <StatusBadge status={o.status} /> },
  ]

  const bulk = (s: OrderStatus) => {
    ask(`Passer ${sel.size} commande(s) au statut « ${STATUS_LABEL[s]} » ?`, () => {
      void (async () => { try { for (const id of sel) await setOrderStatus(Number(id), s, 'Action groupée'); toast(`${sel.size} commande(s) mise(s) à jour`); setSel(new Set()) } catch { /* toast global */ } })()
    }, s === 'cancelled')
  }
  const ids = [...sel].join(',')
  const open = (kind: 'order' | 'delivery') => window.open(`/admin/print/${kind}?ids=${ids}`, '_blank')

  const exportCsv = () => downloadCsv('commandes.csv', [
    ['N°', 'Date', 'Client', 'Téléphone', 'Email', 'Pays', 'Wilaya', 'Adresse', 'Articles', 'Sous-total', 'Remise', 'Livraison', 'TVA incluse', 'Total', 'Code promo', 'Encaissé', 'Statut'],
    ...rows.map((o) => [o.number, fmtDateTime(o.date), o.customer, o.phone, o.email, o.country, o.region, o.address,
      o.items.map((i) => `${i.name} x${i.qty}`).join(' | '), o.subtotal, o.discount, o.shipping, o.tax, o.total, o.promo, o.paid ? 'Oui' : 'Non', STATUS_LABEL[o.status]]),
  ])

  return (
    <>
      <PageHead title="Commandes" sub={`${db.orders.length} commandes au total`}
        actions={<><button className="abtn" onClick={exportCsv}>Exporter CSV</button><Link className="abtn abtn--primary" to="/admin/orders/new">+ Nouvelle commande</Link></>} />

      <section className="card filters-bar">
        <div className="filters-bar__grid">
          <Field label="Recherche"><input className="ainput" placeholder="N°, client, téléphone, ville…" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
          <Field label="Statut"><select className="ainput" value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">Tous</option>{ALL_STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></Field>
          <Field label="Pays"><select className="ainput" value={country} onChange={(e) => setCountry(e.target.value)}><option value="all">Tous</option><option value="DZ">Algérie</option><option value="TN">Tunisie</option></select></Field>
          <Field label="Paiement"><select className="ainput" value={paid} onChange={(e) => setPaid(e.target.value)}><option value="all">Tous</option><option value="true">Encaissé</option><option value="false">Non encaissé</option></select></Field>
          <Field label="Du"><input className="ainput" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="Au"><input className="ainput" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>
      </section>

      {sel.size > 0 && (
        <div className="bulk card">
          <strong>{sel.size} sélectionnée(s)</strong>
          <button className="abtn" onClick={() => bulk('confirmed')}>Confirmer</button>
          <button className="abtn" onClick={() => bulk('shipped')}>Expédier</button>
          <button className="abtn" onClick={() => bulk('delivered')}>Livrées</button>
          {can('orders') && <button className="abtn abtn--danger" onClick={() => bulk('cancelled')}>Annuler</button>}
          <span className="adm__spacer" />
          <button className="abtn" onClick={() => open('delivery')}>Imprimer bons de livraison</button>
          <button className="abtn" onClick={() => open('order')}>Imprimer bons de commande</button>
          <button className="abtn abtn--ghost" onClick={() => setSel(new Set())}>Désélectionner</button>
        </div>
      )}

      <DataTable columns={cols} rows={rows} rowKey={(o) => o.id} onRowClick={(o) => nav(`/admin/orders/${o.id}`)} pageSize={15} selection={{ selected: sel, onChange: setSel }} empty="Aucune commande ne correspond aux filtres" />
      {confirmNode}
    </>
  )
}

/* =========================== DÉTAIL =========================== */
export function OrderDetail() {
  const { id } = useParams()
  const db = useDb()
  const nav = useNavigate()
  const toast = useToast()
  const { user } = useAuth()
  const [edit, setEdit] = useState(false)
  const [ask, confirmNode] = useConfirm()
  const order = db.orders.find((o) => o.id === Number(id))
  if (!order) return <div className="card"><p>Commande introuvable.</p><Link className="abtn" to="/admin/orders">← Retour</Link></div>
  const cur = db.settings.currency
  const next = nextStatus(order.status)
  const closed = order.status === 'cancelled' || order.status === 'returned'

  const change = (s: OrderStatus) => { setOrderStatus(order.id, s).then(() => toast(`Statut : ${STATUS_LABEL[s]}`)).catch(() => undefined) }

  return (
    <>
      <PageHead title={`Commande ${order.number}`} sub={`Passée le ${fmtDateTime(order.date)}`}
        actions={<>
          <Link className="abtn" to="/admin/orders">← Commandes</Link>
          <a className="abtn" href={`/admin/print/order/${order.id}`} target="_blank" rel="noreferrer">Bon de commande</a>
          <a className="abtn abtn--primary" href={`/admin/print/delivery/${order.id}`} target="_blank" rel="noreferrer">Bon de livraison</a>
        </>} />

      <div className="grid-2 grid-2--wide">
        <section className="card">
          <div className="row-between"><h2>Articles</h2><StatusBadge status={order.status} /></div>
          <div className="dtable__wrap"><table>
            <thead><tr><th>Produit</th><th style={{ textAlign: 'right' }}>PU</th><th style={{ textAlign: 'center' }}>Qté</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
            <tbody>
              {order.items.map((i, k) => (
                <tr key={k}>
                  <td>{i.productId ? <Link to={`/admin/products/${i.productId}`}>{i.name}</Link> : i.name}<small className="sub">{i.brand}{i.shade ? ` · ${i.shade}` : ''}{i.size ? ` · ${i.size}` : ''}</small></td>
                  <td style={{ textAlign: 'right' }}>{fmtMoney(i.unitPrice, cur)}</td><td style={{ textAlign: 'center' }}>{i.qty}</td><td style={{ textAlign: 'right' }}>{fmtMoney(i.unitPrice * i.qty, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <dl className="totals">
            <div><dt>Sous-total</dt><dd>{fmtMoney(order.subtotal, cur)}</dd></div>
            {order.discount > 0 && <div><dt>Remise {order.promo && `(${order.promo})`}</dt><dd>− {fmtMoney(order.discount, cur)}</dd></div>}
            <div><dt>Livraison</dt><dd>{order.shipping ? fmtMoney(order.shipping, cur) : 'Gratuite'}</dd></div>
            <div className="muted"><dt>dont TVA incluse</dt><dd>{fmtMoney(order.tax, cur)}</dd></div>
            <div className="totals__grand"><dt>Total TTC</dt><dd>{fmtMoney(order.total, cur)}</dd></div>
          </dl>
          {order.sampleName && <p className="muted">Échantillon offert : {order.sampleName}</p>}
        </section>

        <div className="stack">
          <section className="card">
            <h2>Traitement</h2>
            <div className="btn-row">
              {next && !closed && <button className="abtn abtn--primary" onClick={() => change(next)}>Passer à « {STATUS_LABEL[next]} »</button>}
              <select className="ainput" value={order.status} onChange={(e) => e.target.value === 'cancelled' || e.target.value === 'returned' ? ask(`Passer la commande ${order.number} en « ${STATUS_LABEL[e.target.value]} » ? Le stock sera remis à jour.`, () => change(e.target.value as OrderStatus)) : change(e.target.value as OrderStatus)} aria-label="Statut">
                {ALL_STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>
            <label className="check"><input type="checkbox" checked={order.paid} onChange={(e) => { setOrderPaid(order.id, e.target.checked).catch(() => undefined) }} /> Paiement encaissé ({order.payment === 'cod' ? 'à la livraison' : 'en ligne'})</label>
          </section>

          <section className="card">
            <div className="row-between"><h2>Client</h2><button className="abtn abtn--ghost" onClick={() => setEdit(true)}>Modifier</button></div>
            <p><strong>{order.customer}</strong></p>
            <p>📞 {order.phone}</p>
            {order.email && <p>✉ {order.email}</p>}
            <p>{order.address}</p>
            <p>{order.region}, {order.country === 'DZ' ? 'Algérie' : 'Tunisie'}{order.deliveryType === 'desk' ? ' · Au bureau (point relais)' : ' · À domicile'}</p>
            {order.notes && <p className="note">Instructions : {order.notes}</p>}
          </section>

          <section className="card">
            <h2>Historique</h2>
            <ol className="timeline">
              {[...order.history].reverse().map((h, i) => (
                <li key={i}><StatusBadge status={h.status} /><span>{fmtDateTime(h.date)}{h.by ? ` · ${h.by}` : ''}{h.note ? ` — ${h.note}` : ''}</span></li>
              ))}
            </ol>
          </section>

          {user?.role === 'superadmin' && (
            <button className="abtn abtn--danger" onClick={() => ask(`Supprimer définitivement la commande ${order.number} ? Cette action est irréversible.`, () => { deleteOrder(order.id).then(() => { toast('Commande supprimée'); nav('/admin/orders') }).catch(() => undefined) })}>Supprimer la commande</button>
          )}
        </div>
      </div>

      {edit && <EditCustomer order={order} onClose={() => setEdit(false)} />}
      {confirmNode}
    </>
  )
}

function EditCustomer({ order, onClose }: { order: Order; onClose: () => void }) {
  const toast = useToast()
  const [v, setV] = useState({ customer: order.customer, phone: order.phone, email: order.email ?? '', address: order.address, region: order.region, country: order.country as Country, notes: order.notes ?? '' })
  const err = !v.customer.trim() ? 'Nom requis' : !v.phone.trim() ? 'Téléphone requis' : !v.address.trim() ? 'Adresse requise' : null
  return (
    <Modal title="Modifier les informations de livraison" onClose={onClose}
      footer={<><button className="abtn" onClick={onClose}>Annuler</button><button className="abtn abtn--primary" disabled={!!err} onClick={() => { updateOrder(order.id, { ...v, email: v.email || undefined, notes: v.notes || undefined }).then(() => { toast('Informations mises à jour'); onClose() }).catch(() => undefined) }}>Enregistrer</button></>}>
      <div className="form-grid">
        <Field label="Nom complet"><input className="ainput" value={v.customer} onChange={(e) => setV({ ...v, customer: e.target.value })} maxLength={120} /></Field>
        <Field label="Téléphone"><input className="ainput" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} maxLength={20} /></Field>
        <Field label="E-mail"><input className="ainput" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
        <Field label="Pays"><select className="ainput" value={v.country} onChange={(e) => setV({ ...v, country: e.target.value as Country, region: '' })}><option value="DZ">Algérie</option><option value="TN">Tunisie</option></select></Field>
        <Field label="Wilaya / Gouvernorat"><select className="ainput" value={v.region} onChange={(e) => setV({ ...v, region: e.target.value })}><option value="">—</option>{REGIONS[v.country].map((r) => <option key={r}>{r}</option>)}</select></Field>
        <Field label="Adresse" className="span-2"><textarea className="ainput" rows={2} value={v.address} onChange={(e) => setV({ ...v, address: e.target.value })} maxLength={400} /></Field>
        <Field label="Instructions" className="span-2"><textarea className="ainput" rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} maxLength={300} /></Field>
      </div>
      {err && <p className="afield__err">{err}</p>}
    </Modal>
  )
}

/* =========================== NOUVELLE COMMANDE (téléphone / réseaux sociaux) =========================== */
export function OrderNew() {
  const db = useDb()
  const nav = useNavigate()
  const toast = useToast()
  const [c, setC] = useState({ customer: '', phone: '', email: '', country: 'DZ' as Country, region: '', address: '', notes: '', promo: '' })
  const [lines, setLines] = useState<{ productId: number; qty: number; shade?: string; size?: string }[]>([])
  const [pid, setPid] = useState('')
  const [errs, setErrs] = useState<string[]>([])
  const products = db.products.filter((p) => p.active)

  const subtotal = lines.reduce((s, l) => { const p = db.products.find((x) => x.id === l.productId)!; return s + lineUnitPrice(p, l.size) * l.qty }, 0)
  const pr = c.promo ? evalPromo(db.promos, c.promo, subtotal) : null
  const disc = pr?.ok ? pr.discount : 0
  const ship = shippingFor(db, c.country, subtotal - disc)

  const addLine = () => {
    const p = db.products.find((x) => x.id === Number(pid))
    if (!p) return
    setLines((l) => [...l, { productId: p.id, qty: 1, shade: p.shades[0]?.name, size: p.sizes[0]?.label }]); setPid('')
  }
  const submit = async () => {
    const e: string[] = []
    if (!c.customer.trim()) e.push('Nom du client requis')
    if (!/^[+\d][\d\s.-]{7,}$/.test(c.phone.trim())) e.push('Téléphone invalide')
    if (!c.region) e.push('Wilaya / gouvernorat requis')
    if (!c.address.trim()) e.push('Adresse requise')
    if (!lines.length) e.push('Ajoutez au moins un produit')
    lines.forEach((l) => { const p = db.products.find((x) => x.id === l.productId)!; if (l.qty > p.stock) e.push(`${p.name} : stock insuffisant (${p.stock})`) })
    setErrs(e)
    if (e.length) return
    try {
      const o = await placeOrder({ customer: c.customer.trim(), phone: c.phone.trim(), email: c.email.trim() || undefined, country: c.country, region: c.region, address: c.address.trim(), notes: c.notes.trim() || undefined, lines, promo: c.promo || undefined }, true)
      toast(`Commande ${o.number} créée`); nav(`/admin/orders/${o.id}`)
    } catch (err) { setErrs([err instanceof Error ? err.message : 'Erreur']) }
  }

  return (
    <>
      <PageHead title="Nouvelle commande" sub="Saisie manuelle (téléphone, réseaux sociaux…)" actions={<Link className="abtn" to="/admin/orders">← Annuler</Link>} />
      <div className="grid-2 grid-2--wide">
        <section className="card">
          <h2>Produits</h2>
          <div className="btn-row">
            <select className="ainput" value={pid} onChange={(e) => setPid(e.target.value)}><option value="">Choisir un produit…</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} — {fmtMoney(p.price, db.settings.currency)} (stock {p.stock})</option>)}</select>
            <button className="abtn abtn--primary" onClick={addLine} disabled={!pid}>Ajouter</button>
          </div>
          {lines.length === 0 ? <p className="muted">Aucun produit ajouté.</p> : (
            <div className="dtable__wrap"><table><tbody>
              {lines.map((l, i) => {
                const p = db.products.find((x) => x.id === l.productId)!
                return (
                  <tr key={i}>
                    <td><strong>{p.name}</strong></td>
                    <td>{p.shades.length > 0 && <select className="ainput" value={l.shade} onChange={(e) => setLines((ls) => ls.map((x, k) => (k === i ? { ...x, shade: e.target.value } : x)))}>{p.shades.map((s) => <option key={s.name}>{s.name}</option>)}</select>}
                      {p.sizes.length > 0 && <select className="ainput" value={l.size} onChange={(e) => setLines((ls) => ls.map((x, k) => (k === i ? { ...x, size: e.target.value } : x)))}>{p.sizes.map((s) => <option key={s.label} value={s.label}>{s.label} — {fmtMoney(s.price, db.settings.currency)}</option>)}</select>}</td>
                    <td style={{ width: 90 }}><input className="ainput" type="number" min={1} value={l.qty} onChange={(e) => setLines((ls) => ls.map((x, k) => (k === i ? { ...x, qty: Math.max(1, +e.target.value || 1) } : x)))} /></td>
                    <td style={{ textAlign: 'right' }}>{fmtMoney(lineUnitPrice(p, l.size) * l.qty, db.settings.currency)}</td>
                    <td><button className="abtn abtn--ghost" onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))} aria-label="Retirer">✕</button></td>
                  </tr>
                )
              })}
            </tbody></table></div>
          )}
          <dl className="totals">
            <div><dt>Sous-total</dt><dd>{fmtMoney(subtotal, db.settings.currency)}</dd></div>
            {disc > 0 && <div><dt>Remise ({c.promo.toUpperCase()})</dt><dd>− {fmtMoney(disc, db.settings.currency)}</dd></div>}
            <div><dt>Livraison</dt><dd>{lines.length ? (ship.fee ? fmtMoney(ship.fee, db.settings.currency) : 'Gratuite') : '—'}</dd></div>
            <div className="totals__grand"><dt>Total</dt><dd>{fmtMoney(lines.length ? subtotal - disc + ship.fee : 0, db.settings.currency)}</dd></div>
          </dl>
        </section>

        <section className="card">
          <h2>Client & livraison</h2>
          <div className="form-grid">
            <Field label="Nom complet *"><input className="ainput" value={c.customer} onChange={(e) => setC({ ...c, customer: e.target.value })} maxLength={120} /></Field>
            <Field label="Téléphone *"><input className="ainput" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} maxLength={20} /></Field>
            <Field label="E-mail"><input className="ainput" type="email" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} /></Field>
            <Field label="Code promo" error={c.promo && pr && !pr.ok ? 'Code non valable' : null}><input className="ainput" value={c.promo} onChange={(e) => setC({ ...c, promo: e.target.value })} /></Field>
            <Field label="Pays"><select className="ainput" value={c.country} onChange={(e) => setC({ ...c, country: e.target.value as Country, region: '' })}><option value="DZ">Algérie</option><option value="TN">Tunisie</option></select></Field>
            <Field label="Wilaya / Gouvernorat *"><select className="ainput" value={c.region} onChange={(e) => setC({ ...c, region: e.target.value })}><option value="">—</option>{REGIONS[c.country].map((r) => <option key={r}>{r}</option>)}</select></Field>
            <Field label="Adresse *" className="span-2"><textarea className="ainput" rows={2} value={c.address} onChange={(e) => setC({ ...c, address: e.target.value })} maxLength={400} /></Field>
            <Field label="Instructions" className="span-2"><textarea className="ainput" rows={2} value={c.notes} onChange={(e) => setC({ ...c, notes: e.target.value })} maxLength={300} /></Field>
          </div>
          {errs.length > 0 && <ul className="errlist" role="alert">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
          <button className="abtn abtn--primary abtn--block" onClick={submit}>Créer la commande</button>
        </section>
      </div>
    </>
  )
}

/* =========================== IMPRESSION =========================== */
export function PrintPage() {
  const { kind, id } = useParams()
  const [sp] = useSearchParams()
  const db = useDb()
  if (kind !== 'order' && kind !== 'delivery') return <Navigate to="/admin" replace />
  const ids = id ? [Number(id)] : (sp.get('ids') ?? '').split(',').map(Number).filter(Boolean)
  const orders = ids.map((i) => db.orders.find((o) => o.id === i)).filter((o): o is Order => !!o)
  if (!orders.length) return <p style={{ padding: 24 }}>Aucune commande à imprimer.</p>
  if (orders.length === 1) return <OrderDoc order={orders[0]} kind={kind} settings={db.settings} />
  return (
    <div className="doc-page doc-stack">
      <div className="doc-toolbar">
        <button className="btn btn-primary" onClick={() => window.print()}>Imprimer {orders.length} documents</button>
        <button className="btn chip" onClick={() => window.close()}>Fermer</button>
      </div>
      {orders.map((o) => <OrderDoc key={o.id} order={o} kind={kind} settings={db.settings} bare />)}
    </div>
  )
}
