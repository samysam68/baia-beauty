import { useState } from 'react'
import { useDb } from '../../db/store'
import { fmtDateTime } from '../csv'
import { DataTable, Field, PageHead } from '../ui'

export default function ActivityPage() {
  const db = useDb()
  const [q, setQ] = useState('')
  const [user, setUser] = useState('all')
  const users = [...new Set(db.activity.map((a) => a.user))]
  const rows = db.activity.filter((a) => (user === 'all' || a.user === user) && (!q || `${a.action} ${a.entity}`.toLowerCase().includes(q.toLowerCase())))
  return (
    <>
      <PageHead title="Journal d’activité" sub="Qui a fait quoi dans le back-office (300 dernières actions)" />
      <section className="card filters-bar"><div className="filters-bar__grid">
        <Field label="Recherche"><input className="ainput" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Action, élément…" /></Field>
        <Field label="Utilisateur"><select className="ainput" value={user} onChange={(e) => setUser(e.target.value)}><option value="all">Tous</option>{users.map((u) => <option key={u}>{u}</option>)}</select></Field>
      </div></section>
      <DataTable rowKey={(a) => a.id} rows={rows} pageSize={20} empty="Aucune activité enregistrée pour le moment"
        columns={[
          { key: 'date', label: 'Date', sort: (a) => a.date, render: (a) => fmtDateTime(a.date) },
          { key: 'user', label: 'Utilisateur', sort: (a) => a.user, render: (a) => <strong>{a.user}</strong> },
          { key: 'action', label: 'Action', sort: (a) => a.action, render: (a) => a.action },
          { key: 'entity', label: 'Élément', render: (a) => a.entity },
        ]} />
    </>
  )
}
