import { useState, type CSSProperties, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Carousel from '../components/Carousel'
import Icon from '../components/Icon'
import ProductCard from '../components/ProductCard'
import BrandsMarquee from '../components/BrandsMarquee'
import { collapseGroups } from '../db/variants'
import { AnimatePresence, EASE, MotionLink, Reveal, Section, curtain, kicker, line, motion, shake, tile, useHeroParallax, useMotionOk, usePress, zoom } from '../components/motion'
import TeamSection from '../components/TeamSection'
import { subscribe_, useDb } from '../db/store'
import { useLang } from '../hooks/useMoney'
import { useHome } from '../hooks/useHome'
import { seoFor, useSeo } from '../seo'
import './Home.css'

/**
 * Page d'accueil — reprise fidèle de la maquette baia-beauty-motion.html :
 * design éditorial (titres serif, filets dorés, tuiles en arche), révélations bi-directionnelles en cascade,
 * transition « encre liquide » du diaporama, bascule 3D au survol, parallaxe du hero, micro-interactions.
 * Tous les textes restent modifiables dans Back-office → Page d'accueil (champ vide = texte par défaut).
 */
export default function Home() {
  const { t } = useTranslation()
  const { tr, lang } = useLang()
  const db = useDb()
  const { home, pick } = useHome()
  const [subscribed, setSubscribed] = useState(false)
  const ok = useMotionOk()
  const press = usePress()
  const hero = useHeroParallax()
  // changement d'état du formulaire (inscription puis remerciement) : fondu doux
  const swap = ok ? { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -8 }, transition: { duration: 0.3, ease: EASE } } : {}
  const brandOfMonth = db.brands.find((b) => b.featured && b.active)
  const cats = db.categories.filter((c) => c.active).sort((a, b) => a.order - b.order)
  const flagged = db.products.filter((p) => p.active && (p.badge === 'bestSeller' || p.badge === 'sale' || p.badge === 'new'))
  const weekPick = collapseGroups(flagged.length ? flagged : db.products.filter((p) => p.active)).slice(0, 4) // repli : jamais de section vide
  const social = db.social.filter((s) => s.active)
  const brandNews = (db.brandNews ?? []).filter((n) => n.active).sort((a, b) => a.order - b.order).slice(0, 6)
  useSeo({
    ...seoFor('home'), image: db.seo?.social.ogImage,
    jsonLd: [{ '@context': 'https://schema.org', '@type': 'Organization', name: db.settings.shopName, url: location.origin, logo: location.origin + '/brand/logo-marine.png' },
      { '@context': 'https://schema.org', '@type': 'WebSite', name: db.settings.shopName, url: location.origin, potentialAction: { '@type': 'SearchAction', target: location.origin + '/search?q={search_term_string}', 'query-input': 'required name=search_term_string' } }],
  })

  const [subErr, setSubErr] = useState<string | null>(null)
  const onSubscribe = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const input = form.querySelector<HTMLInputElement>('input[type="email"]')
    const row = form.querySelector('.news__row')
    // e-mail vide ou invalide : petit tremblement de la ligne, puis focus sur le champ
    if (!input || !input.value || !input.checkValidity()) { if (row) shake(row); input?.focus(); return }
    const r = await subscribe_(input.value, 'footer', lang)
    setSubErr(r.ok ? null : r.error ?? 'Erreur')
    setSubscribed(r.ok)
    if (!r.ok && row) shake(row)
  }

  /** En-tête de section : intitulé doré + grand titre serif qui « sort » de sa ligne, lien optionnel à droite. */
  const head = (k: string, title: string, to?: string, link?: string) => (
    <div className="hhead">
      <div>
        <Reveal as="p" className="kicker" v={kicker}>{k}</Reveal>
        <div className="hhead__clip"><Reveal as="h2" className="section__title" v={line}>{title}</Reveal></div>
      </div>
      {to && link && <MotionLink to={to} className="hlink" {...press}>{link} <span aria-hidden="true">→</span></MotionLink>}
    </div>
  )

  return (
    <div className="home">
      {/* Hero : glisse de 0 à 90 px pendant qu'on le fait défiler hors de l'écran (parallaxe) */}
      <motion.div className="home__hero" style={ok ? { y: hero.y } : undefined}>
        <Carousel />
      </motion.div>

      <div className="home__body">
        {/* 3 avantages */}
        <Section className="usps">
          <div className="container usps__row">
            {[
              ['cash', 'usp1'],
              ['shield', 'usp2'],
              ['truck', 'usp3'],
            ].map(([icon, k], n) => (
              <Reveal className="usp" key={k} v={kicker}>
                <span className="usp__icon"><Icon name={icon as 'cash'} size={22} /></span>
                <div>
                  <strong>{pick(home.usps[n]?.title, t(`home.${k}`))}</strong>
                  <p>{pick(home.usps[n]?.text, t(`home.${k}t`))}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </Section>

        {/* Bandeau de marques qui défile en continu */}
        <BrandsMarquee />

        {/* Catégories : tuiles en arche, bascule 3D au survol */}
        <Section className="container section">
          {head(t('home.kickerCats'), pick(home.categoriesTitle, t('home.categories')), '/shop', t('common.viewAll'))}
          <ul className="cats">
            {cats.map((c, n) => (
              <Reveal as="li" key={c.key} v={tile} style={{ '--n': n } as CSSProperties}>
                <Link to={`/c/${c.key}`} className="cat">
                  <span className="cat__frame">
                    <span className="flip">
                      <img className="flip__face--front" src={c.img} alt="" loading="lazy" />
                      <span className="flip__face--back" aria-hidden="true">
                        <span className="flip__title">{tr(c.name)}</span>
                        <span className="flip__hint">{t('home.flipHint')}</span>
                      </span>
                    </span>
                  </span>
                  <span className="cat__label">{tr(c.name)} <i aria-hidden="true">→</i></span>
                </Link>
              </Reveal>
            ))}
          </ul>
        </Section>

        {/* Choix de la semaine : bascule 3D des visuels au survol */}
        <Section className="container section">
          {head(t('home.kickerPick'), pick(home.weekPickTitle, t('home.weekPick')), '/shop', t('common.viewAll'))}
          <div className="grid4 picks">
            {weekPick.map((p) => (
              <Reveal key={p.id} v={tile}><ProductCard product={p} fx={ok} /></Reveal>
            ))}
          </div>
        </Section>

        {/* Actualité des marques : visuel carré + bandeau bleu nuit (marque, texte, lien) — gérée dans Back-office → Actualité des marques */}
        {brandNews.length > 0 && (
          <Section className="container section">
            {head(t('home.kickerBrandNews'), pick(home.newsTitle, t('home.newsTitle')))}
            <div className="bnews">
              {brandNews.map((n) => {
                const to = n.link || (n.brandId ? `/b/${n.brandId}` : '')
                const name = tr(n.title) || n.title.fr || db.brands.find((b) => b.id === n.brandId)?.name || ''
                const inner = (
                  <>
                    <span className="bnews__pic">
                      <img src={n.img} alt={name} loading="lazy" />
                      {n.logo && <span className="bnews__logo"><img src={n.logo} alt="" /></span>}
                    </span>
                    <span className="bnews__body">
                      <span className="bnews__title">{name}</span>
                      {tr(n.text) && <span className="bnews__text">{tr(n.text)}</span>}
                      {to && <span className="bnews__more">{t('home.newsMore')} <span aria-hidden="true">→</span></span>}
                    </span>
                  </>
                )
                return (
                  <Reveal key={n.id} v={tile} className="bnews__item">
                    {/^https?:/i.test(to) ? <a href={to} target="_blank" rel="noreferrer" className="bnews__card">{inner}</a>
                      : to ? <Link to={to} className="bnews__card">{inner}</Link>
                        : <div className="bnews__card">{inner}</div>}
                  </Reveal>
                )
              })}
            </div>
          </Section>
        )}

        {/* Concept BAIA : image en rideau, texte en cascade */}
        <Section className="container section">
          <div className="concept">
            <Reveal className="concept__media" v={curtain}>
              {home.concept.img ? (
                <span className="concept__pic"><img src={home.concept.img} alt="" loading="lazy" /></span>
              ) : (
                /* Par défaut : le logo BAÏA mis en scène en bleu nuit sur une arche blanc ivoire (halo doré, filigranes, reflet) */
                <span className="concept__pic concept__pic--brand">
                  <span className="brandart__glow" aria-hidden="true" />
                  <span className="brandart__arch brandart__arch--1" aria-hidden="true" />
                  <span className="brandart__arch brandart__arch--2" aria-hidden="true" />
                  <span className="brandart__center">
                    <img className="brandart__logo" src="/brand/logo-marine-ar.png" alt="BAÏA BEAUTY" loading="lazy" />
                    <span className="brandart__rule" aria-hidden="true" />
                    <span className="brandart__tag">{t('home.brandArt')}</span>
                  </span>
                  <span className="brandart__sheen" aria-hidden="true" />
                </span>
              )}
            </Reveal>
            <div className="concept__body">
              <Reveal as="p" className="kicker" v={kicker}>{home.concept.eyebrow || 'BAIA'}</Reveal>
              <Reveal as="h2" v={tile}>{pick(home.concept.title, t('home.concept'))}</Reveal>
              <Reveal as="p" className="concept__text" v={tile}>{pick(home.concept.text, t('home.conceptText'))}</Reveal>
              <Reveal v={tile}><MotionLink to="/editorial" className="btn-line" {...press}>{pick(home.concept.cta, t('nav.editorial'))} <span aria-hidden="true">→</span></MotionLink></Reveal>
            </div>
          </div>
        </Section>

        {/* TikTok / Instagram */}
        {social.length > 0 && (
          <Section className="container section">
            {head(t('home.kickerSocial'), pick(home.socialTitle, t('home.social')))}
            <div className="social">
              {social.map((s, n) => (
                <Reveal as="a" key={s.id} v={zoom} style={{ '--n': n } as CSSProperties} href={s.url} target="_blank" rel="noreferrer" className="social__item">
                  <span className="social__pic"><img src={s.img} alt={s.handle} loading="lazy" /></span>
                  <span className="social__cap"><Icon name={s.platform === 'tiktok' ? 'play' : 'instagram'} size={15} /> @{s.handle.replace(/^@/, '')}</span>
                </Reveal>
              ))}
            </div>
          </Section>
        )}

        <TeamSection flip />


        {/* Marque du mois : visuel cinématique cliquable vers la page marque */}
        {brandOfMonth && (
          <Section className="container section">
            <Reveal className="brand-month__wrap" v={curtain}>
              <Link to={`/b/${brandOfMonth.id}`} className="brand-month">
                <img src={brandOfMonth.img} alt={brandOfMonth.name} loading="lazy" />
                <div className="brand-month__txt">
                  <p className="kicker kicker--light">{t('home.brandMonth')}</p>
                  <h2>{pick(home.brandMonth.title, brandOfMonth.name)}</h2>
                  <p>{pick(home.brandMonth.text, t('home.brandMonthText'))}</p>
                  <motion.span className="btn btn-ghost" {...press}>{pick(home.brandMonth.cta, t('home.discoverBrand'))}</motion.span>
                </div>
              </Link>
            </Reveal>
          </Section>
        )}

        {/* Newsletter / CRM : bandeau bleu nuit */}
        <Section className="container section section--last">
          <Reveal as="form" className="news" v={zoom} onSubmit={onSubscribe} noValidate>
            <span className="news__glow" aria-hidden="true" />
            <p className="kicker kicker--light">{t('home.kickerNews')}</p>
            <h2>{pick(home.newsletter.title, t('home.newsletterTitle'))}</h2>
            <p className="news__text">{pick(home.newsletter.text, t('home.newsletterText'))}</p>
            <AnimatePresence mode="wait" initial={false}>
              {subscribed ? (
                <motion.p key="thanks" role="status" {...swap}><strong>{t('home.newsletterThanks')}</strong></motion.p>
              ) : (
                <motion.div key="row" className="news__row" {...swap}>
                  <input name="email" type="email" required placeholder={t('home.newsletterPlaceholder')} aria-label={t('home.newsletterPlaceholder')} />
                  <motion.button className="btn btn-accent" type="submit" {...press}>{pick(home.newsletter.cta, t('home.newsletterCta'))}</motion.button>
                </motion.div>
              )}
            </AnimatePresence>
            {subErr && <p className="err" role="alert">{subErr}</p>}
          </Reveal>
        </Section>
      </div>
    </div>
  )
}
