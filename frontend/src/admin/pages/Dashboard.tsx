import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDb } from '../../db/store'
import { addDays, buildTraffic, computeStats, type Filters, type Gran } from '../../db/stats'
import { dayKey } from '../../db/dates'
import { api } from '../../api'
import { STATUS_LABEL } from '../../db/logic'
import { ComboChart, Donut, Funnel, HBars, LineChart } from '../charts'
import { downloadCsv, fmtMoney, fmtNum } from '../csv'
import { useVisitorsOnline } from '../../realtime'
import { PageHead } from '../ui'

type Preset = 'today' | '7d' | '30d' | '90d' | 'month' | 'lastMonth' | 'year' | 'custom'
const PRESETS: { id: Preset; label: string }[] = [
  { id: 'today', label: "Aujourd'hui" }, { id: '7d', label: '7 jours' }, { id: '30d', label: '30 jours' }, { id: '90d', label: '90 jours' },
  { id: 'month', label: 'Ce mois' }, { id: 'lastMonth', label: 'Mois dernier' }, { id: 'year', label: 'Cette année' }, { id: 'custom', label: 'Personnalisé' },
]

function presetRange(p: Preset, today: string): { from: string; to: string; gran: Gran } {
  const [y, m] = today.split('-').map(Number)
  switch (p) {
    case 'today': return { from: today, to: today, gran: 'day' }
    case '7d': return { from: addDays(today, -6), to: today, gran: 'day' }
    case '30d': return { from: addDays(today, -29), to: today, gran: 'day' }
    case '90d': return { from: addDays(today, -89), to: today, gran: 'week' }
    case 'month': return { from: `${y}-${String(m).padStart(2, '0')}-01`, to: today, gran: 'day' }
    case 'lastMonth': { const d = new Date(y, m - 2, 1); const e = new Date(y, m - 1, 0); return { from: dayKey(d), to: dayKey(e), gran: 'day' } }
    case 'year': return { from: `${y}-01-01`, to: today, gran: 'month' }
    default: return { from: addDays(today, -29), to: today, gran: 'day' }
  }
}

function Delta({ cur, prev, invert = false }: { cur: number; prev: number; invert?: boolean }) {
  if (!prev) return <small className="delta delta--flat">—</small>
  const p = ((cur - prev) / prev) * 100
  const good = invert ? p < 0 : p > 0
  return <small className={`delta ${Math.abs(p) < 0.05 ? 'delta--flat' : good ? 'delta--up' : 'delta--down'}`}>{p > 0 ? '▲' : p < 0 ? '▼' : '='} {fmtNum(Math.abs(p), 1)} % vs période préc.</small>
}

function Kpi({ label, value, cur, prev, invert }: { label: string; value: string; cur: number; prev: number; invert?: boolean }) {
  return <div className="kpi"><span>{label}</span><strong>{value}</strong><Delta cur={cur} prev={prev} invert={invert} /></div>
}

interface SearchStats { total: number; unique: number; zero: number; top: { query: string; count: number; avgResults: number }[]; noResults: { query: string; count: number }[]; daily: { date: string; count: number }[] }

/** Analyse des recherches des clients : mots-clés populaires et recherches sans résultat (produits à ajouter au catalogue). */
function SearchInsights({ from, to }: { from: string; to: string }) {
  const [d, setD] = useState<SearchStats | null>(null)
  useEffect(() => {
    let alive = true
    api<SearchStats>('GET', `/api/admin/search-stats?from=${from}&to=${to}`).then((r) => alive && setD(r)).catch(() => alive && setD(null))
    return () => { alive = false }
  }, [from, to])
  if (!d) return <p className="muted">Chargement des recherches…</p>
  const rate = d.total ? (d.zero / d.total) * 100 : 0
  return (
    <>
      <h2>Recherches des clients</h2>
      <div className="kpis" style={{ marginBottom: 12 }}>
        <div className="kpi"><span>Recherches</span><strong>{fmtNum(d.total)}</strong></div>
        <div className="kpi"><span>Mots-clés différents</span><strong>{fmtNum(d.unique)}</strong></div>
        <div className="kpi"><span>Sans résultat</span><strong>{fmtNum(rate, 1)} %</strong><small className="delta delta--flat">{fmtNum(d.zero)} recherches</small></div>
      </div>
      <div className="grid-2">
        <div><h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>Mots-clés les plus recherchés</h3><HBars items={d.top.slice(0, 10).map((x) => ({ name: x.query, value: x.count, sub: x.avgResults ? `${x.avgResults} résultat(s)` : 'aucun résultat' }))} fmt={(n) => fmtNum(n)} /></div>
        <div><h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>Recherches sans résultat — produits à ajouter ?</h3><HBars items={d.noResults.slice(0, 10).map((x) => ({ name: x.query, value: x.count }))} fmt={(n) => fmtNum(n)} /></div>
      </div>
    </>
  )
}

export default function Dashboard() {
  const db = useDb()
  const online = useVisitorsOnline()
  const today = dayKey(new Date())
  const [tab, setTab] = useState<'sales' | 'marketing'>('sales')
  const [preset, setPreset] = useState<Preset>('30d')
  const [f, setF] = useState<Filters>({ ...presetRange('30d', today), cat: 'all', brand: 'all', country: 'all', status: 'valid' })

  const applyPreset = (p: Preset) => {
    setPreset(p)
    if (p !== 'custom') setF((x) => ({ ...x, ...presetRange(p, today) }))
  }
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((x) => ({ ...x, [k]: v }))
  const valid = f.from <= f.to && f.to <= today
  const [traffic, setTraffic] = useState<ReturnType<typeof buildTraffic> | null>(null)
  useEffect(() => {
    let alive = true
    const from = addDays(today, -400)
    api<{ rows: Parameters<typeof buildTraffic>[0] }>('GET', `/api/admin/traffic?from=${from}&to=${today}`).then((r) => alive && setTraffic(buildTraffic(r.rows))).catch(() => alive && setTraffic(new Map()))
    return () => { alive = false }
  }, [today])
  const stats = useMemo(() => (valid && traffic ? computeStats(db, f, traffic) : null), [db, f, valid, traffic])
  const filtersOn = f.cat !== 'all' || f.brand !== 'all' || f.country !== 'all' || f.status !== 'valid'
  const lowStock = db.products.filter((p) => p.active && p.stock <= db.settings.lowStockThreshold)
  const pending = db.orders.filter((o) => o.status === 'pending').length
  const cur = db.settings.currency

  const exportCsv = () => {
    if (!stats) return
    downloadCsv(`ventes_${f.from}_${f.to}.csv`, [
      ['Période', "Chiffre d'affaires", 'Commandes', 'Unités', 'Sessions', 'Utilisateurs'],
      ...stats.cur.series.map((s) => [s.label, Math.round(s.revenue), s.orders, s.units, s.sessions, s.users]),
    ])
  }

  return (
    <>
      <PageHead title="Tableau de bord" sub={`Du ${f.from.split('-').reverse().join('/')} au ${f.to.split('-').reverse().join('/')}${stats ? ` · ${stats.days} jour${stats.days > 1 ? 's' : ''}` : ''}`}
        actions={<button className="abtn" onClick={exportCsv} disabled={!stats}>Exporter CSV</button>} />

      {(pending > 0 || lowStock.length > 0) && (
        <div className="alerts">
          {pending > 0 && <Link to="/admin/orders" className="alert alert--amber"><b>{pending}</b> commande{pending > 1 ? 's' : ''} en attente de traitement</Link>}
          {lowStock.length > 0 && <Link to="/admin/products" className="alert alert--red"><b>{lowStock.length}</b> produit{lowStock.length > 1 ? 's' : ''} en stock faible ou en rupture</Link>}
        </div>
      )}

      {/* ---------- Filtres ---------- */}
      <section className="filters-bar card">
        <div className="seg" role="group" aria-label="Période">
          {PRESETS.map((p) => <button key={p.id} className={preset === p.id ? 'is-on' : ''} onClick={() => applyPreset(p.id)}>{p.label}</button>)}
        </div>
        <div className="filters-bar__grid">
          <label className="afield"><span className="afield__label">Du</span><input className="ainput" type="date" max={today} value={f.from} onChange={(e) => { setPreset('custom'); set('from', e.target.value) }} /></label>
          <label className="afield"><span className="afield__label">Au</span><input className="ainput" type="date" max={today} value={f.to} onChange={(e) => { setPreset('custom'); set('to', e.target.value) }} /></label>
          <label className="afield"><span className="afield__label">Regrouper par</span>
            <select className="ainput" value={f.gran} onChange={(e) => set('gran', e.target.value as Gran)}>
              <option value="day">Jour</option><option value="week">Semaine</option><option value="month">Mois</option>
            </select></label>
          <label className="afield"><span className="afield__label">Catégorie</span>
            <select className="ainput" value={f.cat} onChange={(e) => set('cat', e.target.value)}>
              <option value="all">Toutes</option>{db.categories.map((c) => <option key={c.key} value={c.key}>{c.name.fr}</option>)}
            </select></label>
          <label className="afield"><span className="afield__label">Marque</span>
            <select className="ainput" value={f.brand} onChange={(e) => set('brand', e.target.value)}>
              <option value="all">Toutes</option>{db.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></label>
          <label className="afield"><span className="afield__label">Pays</span>
            <select className="ainput" value={f.country} onChange={(e) => set('country', e.target.value)}>
              <option value="all">Tous</option><option value="DZ">Algérie</option><option value="TN">Tunisie</option>
            </select></label>
          <label className="afield"><span className="afield__label">Statut des commandes</span>
            <select className="ainput" value={f.status} onChange={(e) => set('status', e.target.value)}>
              <option value="valid">Valides uniquement</option><option value="all">Tous</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
        </div>
        {filtersOn && <button className="abtn abtn--ghost" onClick={() => setF((x) => ({ ...x, cat: 'all', brand: 'all', country: 'all', status: 'valid' }))}>Réinitialiser les filtres</button>}
      </section>

      {!stats ? (
        valid ? <p className="card muted">Chargement des statistiques…</p> : <p className="card muted">Période invalide : la date de début doit précéder la date de fin (et ne pas être dans le futur).</p>
      ) : (
        <>
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'sales'} className={tab === 'sales' ? 'is-on' : ''} onClick={() => setTab('sales')}>Dashboard ventes</button>
            <button role="tab" aria-selected={tab === 'marketing'} className={tab === 'marketing' ? 'is-on' : ''} onClick={() => setTab('marketing')}>Dashboard commercial & marketing</button>
          </div>

          {tab === 'sales' ? (
            <>
              <div className="kpis">
                <Kpi label="Chiffre d'affaires" value={fmtMoney(stats.cur.kpi.revenue, cur)} cur={stats.cur.kpi.revenue} prev={stats.prev.kpi.revenue} />
                <Kpi label="Commandes" value={fmtNum(stats.cur.kpi.orders)} cur={stats.cur.kpi.orders} prev={stats.prev.kpi.orders} />
                <Kpi label="Panier moyen" value={fmtMoney(Math.round(stats.cur.kpi.avgBasket), cur)} cur={stats.cur.kpi.avgBasket} prev={stats.prev.kpi.avgBasket} />
                <Kpi label="Unités vendues" value={fmtNum(stats.cur.kpi.units)} cur={stats.cur.kpi.units} prev={stats.prev.kpi.units} />
              </div>

              <section className="card">
                <h2>Ventes par {f.gran === 'day' ? 'jour' : f.gran === 'week' ? 'semaine' : 'mois'}</h2>
                <ComboChart data={stats.cur.series.map((s) => ({ label: s.label, bar: Math.round(s.revenue), line: s.orders }))}
                  barName={`Chiffre d'affaires (${cur})`} lineName="Commandes" fmtBar={(n) => fmtMoney(n, cur)} />
              </section>

              <div className="grid-2">
                <section className="card">
                  <h2>Produits les plus vendus</h2>
                  <HBars items={stats.cur.topSold.slice(0, 8).map((p) => ({ name: p.name, value: p.qty, sub: fmtMoney(p.revenue, cur) }))} fmt={(n) => `${fmtNum(n)} u.`} />
                </section>
                <section className="card">
                  <h2>Chiffre d'affaires par catégorie</h2>
                  <Donut items={stats.cur.byCat} fmt={(n) => fmtMoney(n, cur)} />
                </section>
                <section className="card">
                  <h2>Commandes par statut</h2>
                  <Donut items={stats.cur.byStatus.map((s) => ({ name: STATUS_LABEL[s.name] ?? s.name, value: s.value }))} />
                </section>
                <section className="card">
                  <h2>Top villes / wilayas</h2>
                  <HBars items={stats.cur.byRegion.slice(0, 8).map((r) => ({ name: r.name, value: r.revenue, sub: `${r.orders} cmd` }))} fmt={(n) => fmtMoney(n, cur)} />
                </section>
              </div>
            </>
          ) : (
            <>
              <div className="kpis">
                <Kpi label="Utilisateurs / jour (moy.)" value={fmtNum(stats.cur.kpi.users / stats.days)} cur={stats.cur.kpi.users / stats.days} prev={stats.prev.kpi.users / stats.days} />
                <Kpi label="Sessions ouvertes" value={fmtNum(stats.cur.kpi.sessions)} cur={stats.cur.kpi.sessions} prev={stats.prev.kpi.sessions} />
                <Kpi label="Commandes / session" value={fmtNum(stats.cur.kpi.ordersPerSession, 3)} cur={stats.cur.kpi.ordersPerSession} prev={stats.prev.kpi.ordersPerSession} />
                <Kpi label="Taux de conversion" value={`${fmtNum(stats.cur.kpi.conversion, 2)} %`} cur={stats.cur.kpi.conversion} prev={stats.prev.kpi.conversion} />
                <Kpi label="Pages vues" value={fmtNum(stats.cur.kpi.pageViews)} cur={stats.cur.kpi.pageViews} prev={stats.prev.kpi.pageViews} />
                <div className="kpi"><span>Visiteurs en ligne</span><strong>{fmtNum(online)}</strong><small className="delta delta--flat">en direct (Socket.io)</small></div>
                <Kpi label="Nouveaux utilisateurs" value={fmtNum(stats.cur.kpi.newUsers)} cur={stats.cur.kpi.newUsers} prev={stats.prev.kpi.newUsers} />
              </div>

              <section className="card">
                <h2>Utilisateurs et sessions par {f.gran === 'day' ? 'jour' : f.gran === 'week' ? 'semaine' : 'mois'}</h2>
                <LineChart labels={stats.cur.series.map((s) => s.label)}
                  series={[{ name: 'Sessions', values: stats.cur.series.map((s) => s.sessions) }, { name: 'Utilisateurs', values: stats.cur.series.map((s) => s.users) }]} />
              </section>

              <div className="grid-2">
                <section className="card">
                  <h2>Produits les plus consultés</h2>
                  <HBars items={stats.cur.topViewed.slice(0, 8).map((p) => ({ name: p.name, value: p.views }))} fmt={(n) => fmtNum(n)} />
                </section>
                <section className="card">
                  <h2>Entonnoir de conversion</h2>
                  <Funnel steps={[
                    { name: 'Sessions', value: stats.cur.funnel.sessions }, { name: 'Fiches produit vues', value: stats.cur.funnel.productViews },
                    { name: 'Ajouts au panier', value: stats.cur.funnel.addToCart }, { name: 'Début de commande', value: stats.cur.funnel.beginCheckout },
                    { name: 'Commandes', value: stats.cur.funnel.purchases },
                  ]} />
                  <p className="muted small">Repérez l'étape où les clients abandonnent le plus (plus grosse baisse entre deux étapes).</p>
                </section>
                <section className="card">
                  <h2>Provenance des visiteurs (pays / IP)</h2>
                  <Donut items={Object.entries(stats.cur.countries).map(([name, value]) => ({ name, value }))} />
                </section>
                <section className="card">
                  <h2>Appareils</h2>
                  <Donut items={Object.entries(stats.cur.devices).map(([name, value]) => ({ name, value }))} />
                </section>
                <section className="card adm__wide"><SearchInsights from={f.from} to={f.to} /></section>
              </div>
              <p className="muted small">Trafic réel lu en base MySQL (tables sessions, page_views, funnel_events). L'historique de démonstration a été généré ; chaque visite de la boutique s'y ajoute en temps réel. La provenance (pays) est estimée d'après la langue du navigateur.</p>
            </>
          )}
        </>
      )}
    </>
  )
}
