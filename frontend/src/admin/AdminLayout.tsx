import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useDb } from '../db/store'
import { useTheme } from '../hooks/useTheme'
import { enablePush } from '../push'
import { markAllRead, onNotice, useNotices, useVisitorsOnline } from '../realtime'
import { ROLE_LABEL, useAuth, type Section } from './auth'
import SecurityBar from './SecurityBar'
import { useToast } from './ui'
import Logo from '../components/Logo'

interface Item { to: string; label: string; section?: Section; end?: boolean; badge?: number }

export default function AdminLayout() {
  const { user, logout, can } = useAuth()
  const db = useDb()
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)
  const [bell, setBell] = useState(false)
  const toast = useToast()
  const notices = useNotices()
  const online = useVisitorsOnline()
  const unread = notices.filter((n) => !n.read).length
  useEffect(() => { const off = onNotice((n) => toast(`${n.title} — ${n.body}`)); return () => { off() } }, [toast])
  const pending = db.orders.filter((o) => o.status === 'pending').length
  const low = db.products.filter((p) => p.active && p.stock <= db.settings.lowStockThreshold).length

  const groups: { title?: string; items: Item[] }[] = [
    { items: [{ to: '/admin', label: 'Tableau de bord', section: 'dashboard', end: true }] },
    { title: 'Ventes', items: [
      { to: '/admin/orders', label: 'Commandes', section: 'orders', badge: pending },
      { to: '/admin/customers', label: 'Clients', section: 'customers' },
    ] },
    { title: 'Catalogue', items: [
      { to: '/admin/products', label: 'Produits', section: 'products', badge: low },
      { to: '/admin/categories', label: 'Catégories', section: 'catalog' },
      { to: '/admin/subcategories', label: 'Sous-catégories', section: 'catalog' },
      { to: '/admin/brands', label: 'Marques', section: 'catalog' },
      { to: '/admin/samples', label: 'Échantillons', section: 'catalog' },
    ] },
    { title: 'Marketing', items: [
      { to: '/admin/promos', label: 'Codes promo', section: 'marketing' },
      { to: '/admin/reviews', label: 'Avis clients', section: 'marketing' },
      { to: '/admin/sms', label: 'SMS', section: 'marketing' },
      { to: '/admin/mailing', label: 'Mailing list', section: 'marketing' },
      { to: '/admin/home', label: 'Page d’accueil', section: 'marketing' },
      { to: '/admin/hero', label: 'Slides d’accueil', section: 'marketing' },
      { to: '/admin/posts', label: 'Éditorial', section: 'marketing' },
      { to: '/admin/brand-news', label: 'Actualité des marques', section: 'marketing' },
      { to: '/admin/social', label: 'Réseaux sociaux', section: 'marketing' },
      { to: '/admin/pages', label: 'Pages (À propos, Contact)', section: 'marketing' },
      { to: '/admin/faq', label: 'FAQ', section: 'marketing' },
      { to: '/admin/team', label: 'Équipe', section: 'marketing' },
      { to: '/admin/messages', label: 'Messages reçus', section: 'marketing' },
    ] },
    { title: 'Boutique', items: [{ to: '/admin/shipping', label: 'Livraison', section: 'shipping' }] },
    { title: 'Administration', items: [
      { to: '/admin/users', label: 'Utilisateurs & rôles', section: 'users' },
      { to: '/admin/seo', label: 'Configuration SEO', section: 'seo' },
      { to: '/admin/mail', label: 'E-mail (SMTP)', section: 'mail' },
      { to: '/admin/settings', label: 'Paramètres', section: 'settings' },
      { to: '/admin/activity', label: 'Journal d’activité', section: 'activity' },
    ] },
  ]

  return (
    <div className="adm">
      <aside className={`adm__side${open ? ' is-open' : ''}`}>
        <Link to="/admin" className="adm__logo"><Logo height={34} /> <small>Back-office</small></Link>
        <nav aria-label="Administration" onClick={() => setOpen(false)}>
          {groups.map((g, gi) => {
            const items = g.items.filter((i) => !i.section || can(i.section))
            if (!items.length) return null
            return (
              <div key={gi} className="adm__group">
                {g.title && <p className="adm__gtitle">{g.title}</p>}
                {items.map((i) => (
                  <NavLink key={i.to} to={i.to} end={i.end}>
                    {i.label}{!!i.badge && <span className="adm__badge">{i.badge}</span>}
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>
        <div className="adm__user">
          <NavLink to="/admin/profile" className="adm__me" onClick={() => setOpen(false)}>
            <span className="adm__avatar">{user?.name.slice(0, 1).toUpperCase()}</span>
            <span><strong>{user?.name}</strong><small>{user && ROLE_LABEL[user.role]}</small></span>
          </NavLink>
        </div>
      </aside>

      <div className="adm__main">
        <header className="adm__top">
          <button className="abtn adm__burger" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>☰</button>
          <span className="adm__spacer" />
          <span className="online" title="Visiteurs connectés au site en ce moment (Socket.io)"><i aria-hidden="true" /> {online} en ligne</span>
          <div className="bell">
            <button className="abtn" onClick={() => { setBell((b) => !b); if (!bell) setTimeout(markAllRead, 1200) }} aria-label="Notifications" aria-expanded={bell}>🔔{unread > 0 && <span className="bell__badge">{unread}</span>}</button>
            {bell && (
              <div className="bell__panel" role="dialog" aria-label="Notifications">
                <div className="bell__head"><span>Notifications</span><button className="abtn abtn--ghost" onClick={() => { void enablePush().then((ok) => toast(ok ? 'Notifications du navigateur activées' : 'Notifications push non configurées (compte OneSignal requis)', ok ? 'ok' : 'err')) }}>Activer le push</button></div>
                {notices.length === 0 ? <p className="bell__empty">Aucune notification pour le moment.<br />Elles arrivent en direct : nouvelles commandes, stock faible, avis à modérer.</p>
                  : notices.map((n) => (
                    <Link key={n.id} to={n.url ?? '/admin'} className={`bell__item${n.read ? '' : ' is-new'}`} onClick={() => setBell(false)}><strong>{n.title}</strong><span>{n.body}</span><small>{new Date(n.at).toLocaleTimeString('fr-FR')}</small></Link>
                  ))}
              </div>
            )}
          </div>
          <Link to="/" target="_blank" className="abtn">Voir le site ↗</Link>
          <button className="abtn" onClick={toggle} aria-label="Changer de thème">{theme === 'dark' ? '☀' : '☾'}</button>
          <button className="abtn abtn--primary" onClick={logout}>Déconnexion</button>
        </header>
        <div className="adm__content">
          <SecurityBar />
          <Outlet />
        </div>
      </div>
    </div>
  )
}
