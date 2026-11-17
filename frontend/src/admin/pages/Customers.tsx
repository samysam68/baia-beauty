import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { STATUS_LABEL } from '../../db/logic'
import { upsert, useDb } from '../../db/store'
import { downloadCsv, fmtDate, fmtMoney } from '../csv'
import { Badge, DataTable, Field, Modal, PageHead, StatusBadge, useToast, type Column } from '../ui'

interface Customer {
  key: string; name: string; phone: string; email?: string; country: string; region: string
  orders: number; spent: number; last: string; first: string; subscribed: boolean; cancelled: number
}

export default function CustomersPage() {
  const db = useDb()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [seg, setSeg] = useState('all')
  const [open, setOpen] = useState<Customer | null>(null)

  const customers = useMemo(() => {
    const subs = new Set(db.subscribers.filter((s) => s.active).map((s) => s.email.toLowerCase()))
    const m = new Map<string, Customer>()
    for (const o of [...db.orders].sort((a, b) => a.date.localeCompare(b.date))) {
      const key = o.phone.replace(/\D/g, '')
      const c = m.get(key) ?? { key, name: o.customer, phone: o.phone, email: o.email, country: o.country, region: o.region, orders: 0, spent: 0, last: o.date, first: o.date, subscribed: false, cancelled: 0 }
      const valid = o.status !== 'cancelled' && o.status !== 'returned'
      if (valid) { c.orders += 1; c.spent += o.total } else c.cancelled += 1
      c.name = o.customer; c.email = o.email ?? c.email; c.region = o.region; c.country = o.country; c.last = o.date
      c.subscribed = !!c.email && subs.has(c.email.toLowerCase())
      m.set(key, c)
    }
    return [...m.values()].sort((a, b) => b.spent - a.spent)
  }, [db.orders, db.subscribers])

  const rows = customers.filter((c) => {
    if (seg === 'repeat' && c.orders < 2) return false
    if (seg === 'vip' && c.spent < 30000) return false
    if (seg === 'new' && c.orders > 1) return false
    if (seg === 'nosub' && (c.subscribed || !c.email)) return false
    const s = q.trim().toLowerCase()
    return !s || `${c.name} ${c.phone} ${c.email ?? ''} ${c.region}`.toLowerCase().includes(s)
  })

  const cols: Column<Customer>[] = [
    { key: 'name', label: 'Client', sort: (c) => c.name, render: (c) => <><strong>{c.name}</strong><small className="sub">{c.phone}{c.email ? ` · ${c.email}` : ''}</small></> },
    { key: 'region', label: 'Ville', sort: (c) => c.region, render: (c) => `${c.region} (${c.country})` },
    { key: 'orders', label: 'Commandes', align: 'center', sort: (c) => c.orders, render: (c) => c.orders },
    { key: 'spent', label: 'Total dépensé', align: 'right', sort: (c) => c.spent, render: (c) => fmtMoney(c.spent, db.settings.currency) },
    { key: 'last', label: 'Dernière commande', sort: (c) => c.last, render: (c) => fmtDate(c.last) },
    { key: 'seg', label: 'Profil', render: (c) => <>{c.spent >= 30000 && <Badge tone="pink">VIP</Badge>} {c.orders >= 2 && <Badge tone="blue">Fidèle</Badge>} {c.orders <= 1 && <Badge>Nouveau</Badge>}</> },
    { key: 'sub', label: 'Newsletter', align: 'center', render: (c) => (c.subscribed ? '✓' : '—') },
  ]

  return (
    <>
      <PageHead title="Clients" sub={`${customers.length} clients (regroupés par numéro de téléphone)`}
        actions={<button className="abtn" onClick={() => downloadCsv('clients.csv', [['Nom', 'Téléphone', 'Email', 'Pays', 'Ville', 'Commandes', 'Total dépensé', 'Dernière commande', 'Newsletter'], ...rows.map((c) => [c.name, c.phone, c.email, c.country, c.region, c.orders, c.spent, fmtDate(c.last), c.subscribed ? 'Oui' : 'Non'])])}>Exporter CSV</button>} />
      <section className="card filters-bar"><div className="filters-bar__grid">
        <Field label="Recherche"><input className="ainput" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, téléphone, e-mail, ville…" /></Field>
        <Field label="Segment"><select className="ainput" value={seg} onChange={(e) => setSeg(e.target.value)}>
          <option value="all">Tous</option><option value="vip">VIP (≥ 30 000 {db.settings.currency})</option><option value="repeat">Fidèles (2+ commandes)</option><option value="new">Nouveaux (1 commande)</option><option value="nosub">Pas inscrits à la newsletter</option>
        </select></Field>
      </div></section>
      <DataTable columns={cols} rows={rows} rowKey={(c) => c.key} onRowClick={setOpen} pageSize={12} />

      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)} wide
          footer={<>{open.email && !open.subscribed && <button className="abtn" onClick={async () => { try { await upsert('subscribers', { email: open.email!, source: 'admin', lang: 'fr', active: true }); toast('Ajouté à la mailing list'); setOpen({ ...open, subscribed: true }) } catch { toast('Déjà dans la liste ou e-mail invalide', 'err') } }}>Ajouter à la mailing list</button>}<button className="abtn abtn--primary" onClick={() => setOpen(null)}>Fermer</button></>}>
          <p>📞 {open.phone}{open.email ? ` · ✉ ${open.email}` : ''} · {open.region} ({open.country})</p>
          <p className="muted">Client depuis le {fmtDate(open.first)} · {open.orders} commande(s) valide(s) · {open.cancelled} annulée(s)/retournée(s) · {fmtMoney(open.spent, db.settings.currency)} dépensés</p>
          <div className="dtable__wrap"><table><thead><tr><th>N°</th><th>Date</th><th>Statut</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead><tbody>
            {db.orders.filter((o) => o.phone.replace(/\D/g, '') === open.key).sort((a, b) => b.date.localeCompare(a.date)).map((o) => (
              <tr key={o.id}><td><Link to={`/admin/orders/${o.id}`}>{o.number}</Link></td><td>{fmtDate(o.date)}</td><td><StatusBadge status={o.status} /></td><td style={{ textAlign: 'right' }}>{fmtMoney(o.total, db.settings.currency)}</td></tr>
            ))}
          </tbody></table></div>
          <p className="muted small">Statuts possibles : {Object.values(STATUS_LABEL).join(', ')}.</p>
        </Modal>
      )}
    </>
  )
}
