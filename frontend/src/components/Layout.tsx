import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '../i18n'
import { useCart } from '../hooks/useCart'
import { useLang, useMoney } from '../hooks/useMoney'
import { useStore } from '../hooks/useStore'
import { useHome } from '../hooks/useHome'
import { useTheme } from '../hooks/useTheme'
import { useDb } from '../db/store'
import { trackView } from '../track'
import { onNotice, startCustomerRealtime, startPresence, stopCustomerRealtime, type Notice } from '../realtime'
import Icon from './Icon'
import WelcomePopup from './WelcomePopup'
import Logo from './Logo'
import SearchBox from './SearchBox'
import { pixelVeil } from './pixelVeil'
import SocialQr from './SocialQr'
import './Layout.css'

export default function Layout() {
  const { t, i18n } = useTranslation()
  const { tr } = useLang()
  const { count } = useCart()
  const { wishlist, user } = useStore()
  const money = useMoney()
  const { theme, toggle } = useTheme()
  const db = useDb()
  const { home, pick } = useHome()
  const cats = db.categories.filter((c) => c.active).sort((a, b) => a.order - b.order)
  const location = useLocation()
  const { pathname } = location
  const [toasts, setToasts] = useState<Notice[]>([])
  useEffect(() => { startPresence() }, [])
  useEffect(() => {
    if (user) void startCustomerRealtime(); else stopCustomerRealtime()
    return () => stopCustomerRealtime()
  }, [user])
  useEffect(() => {
    const off = onNotice((n) => { setToasts((x) => [...x, n]); setTimeout(() => setToasts((x) => x.filter((y) => y.id !== n.id)), 7000) })
    return () => { off() }
  }, [])
  const [menu, setMenu] = useState(false)
  // le superadmin peut désactiver toutes les animations du site (Page d'accueil > Animations)
  useEffect(() => { document.documentElement.classList.toggle('no-anim', !home.animations) }, [home.animations])

  useEffect(() => {
    // changement de variante (format / teinte) : on reste au même endroit de la page
    if (!(location.state as { keepScroll?: boolean } | null)?.keepScroll) window.scrollTo(0, 0)
    const m = pathname.match(/^\/p\/(\d+)/)
    trackView(pathname, m ? Number(m[1]) : undefined)
    setMenu(false)
  }, [pathname])

  if (db.settings.maintenance) {
    return (
      <div className="container empty" style={{ minHeight: '70vh', alignContent: 'center' }}>
        <p className="logo"><Logo height={64} /></p>
        <h1 className="page__title">Site en maintenance</h1>
        <p>Nous revenons très vite. Merci de votre patience.</p>
      </div>
    )
  }

  return (
    <>
      {home.announce.enabled && <div className="announce">
        <span key={i18n.resolvedLanguage}>{pick(home.announce.text, t('announcement', { amount: '{amount}' })).replace('{amount}', money(db.settings.freeShippingThreshold))}</span>
        <nav className="announce__links" aria-label="BAÏA">
          <Link to="/maison">{t('maison.nav')}</Link><Link to="/about">{t('nav.about')}</Link><Link to="/team">{t('nav.team')}</Link><Link to="/faq">{t('footer.faq')}</Link><Link to="/contact">{t('nav.contact')}</Link>
        </nav>
      </div>}

      <header className="header">
        <div className="container header__row">
          <button className="icon-btn header__burger" onClick={() => setMenu((m) => !m)} aria-label={t('header.menu')} aria-expanded={menu}>
            <Icon name={menu ? 'close' : 'menu'} />
          </button>

          <Link to="/" className="logo" aria-label="BAIA">
            <Logo height={40} />
          </Link>

          <SearchBox />

          <div className="header__tools">
            <select className="lang" value={i18n.resolvedLanguage} onChange={(e) => i18n.changeLanguage(e.target.value)} aria-label="Language">
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
            <button className="icon-btn" onClick={(e) => pixelVeil(theme === 'dark' ? 'light' : 'dark', toggle, e.currentTarget.querySelector('svg'))} aria-label={t('header.theme')} aria-pressed={theme === 'dark'}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            <Link to="/account?tab=wishlist" className="icon-btn cart-link header__wish" aria-label={t('header.wishlist')}>
              <Icon name="heart" />
              {wishlist.length > 0 && <span className="cart-link__badge">{wishlist.length}</span>}
            </Link>
            <Link to="/account" className="icon-btn" aria-label={t('header.account')} title={user?.name ?? t('header.account')}>
              <Icon name="user" />
            </Link>
            <Link to="/cart" className="icon-btn cart-link" aria-label={t('header.cart')}>
              <Icon name="bag" />
              {count > 0 && <span className="cart-link__badge">{count}</span>}
            </Link>
          </div>
        </div>

        <nav className={`catbar${menu ? ' is-open' : ''}`} aria-label="Principal">
          <div className="container catbar__row">
            <NavLink to="/shop" end>{t('nav.shop')}</NavLink>
            <NavLink to="/new">{t('nav.new')}</NavLink>
            {cats.map((c) => (
              <NavLink key={c.key} to={`/c/${c.key}`}>{tr(c.name)}</NavLink>
            ))}
            <NavLink to="/brands">{t('nav.brands')}</NavLink>
            <NavLink to="/editorial" className="nav__accent">{t('nav.editorial')}</NavLink>
            <NavLink to="/maison" className="nav__info">{t('maison.nav')}</NavLink>
            <NavLink to="/about" className="nav__info">{t('nav.about')}</NavLink>
            <NavLink to="/team" className="nav__info">{t('nav.team')}</NavLink>
            <NavLink to="/contact" className="nav__info">{t('nav.contact')}</NavLink>
          </div>
        </nav>
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="footer">
        <div className="container footer__grid">
          <div>
            <Link to="/" className="logo"><Logo height={56} tagline /></Link>
            <p className="footer__about">{pick(home.footer.about, t('footer.about'))}</p>
          </div>
          <div>
            <h4>{t('footer.help')}</h4>
            <ul>
              <li><Link to="/faq">{t('footer.shipping')}</Link></li>
              <li><Link to="/faq">{t('footer.returns')}</Link></li>
              <li><Link to="/faq">{t('footer.faq')}</Link></li>
              <li><Link to="/contact">{t('footer.contact')}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t('footer.company')}</h4>
            <ul>
              <li><Link to="/maison">{t('maison.nav')}</Link></li>
              <li><Link to="/about">{t('footer.aboutUs')}</Link></li>
              <li><Link to="/team">{t('footer.team')}</Link></li>
              <li><a href="#">{t('footer.terms')}</a></li>
              <li><a href="#">{t('footer.privacy')}</a></li>
            </ul>
          </div>
          <div>
            <h4>{t('footer.follow')}</h4>
            {/* un seul QR code : il ouvre la page /reseaux avec les liens Instagram, TikTok et Facebook */}
            <SocialQr variant="footer" />
            <p className="footer__pay"><Icon name="cash" size={16} /> {pick(home.footer.pay, t('footer.pay'))}</p>
          </div>
        </div>
        <div className="container footer__bottom">© {new Date().getFullYear()} BAIA · {t('footer.rights')}</div>
      </footer>

      <WelcomePopup />
      <div className="livetoasts" role="status" aria-live="polite">
        {toasts.map((n) => (
          <Link key={n.id} to={n.url ?? '/account?tab=orders'} className="livetoast"><strong>{n.title}</strong><span>{n.body}</span></Link>
        ))}
      </div>
    </>
  )
}
