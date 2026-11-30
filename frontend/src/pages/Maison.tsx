import { type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import BrandsMarquee from '../components/BrandsMarquee'
import { MotionLink, Reveal, Section, curtain, kicker, line, tile, usePress, zoom } from '../components/motion'
import SocialQr from '../components/SocialQr'
import TeamSection from '../components/TeamSection'
import { useDb } from '../db/store'
import { useSeo } from '../seo'
import './Home.css'
import './Maison.css'

/**
 * « La Maison BAÏA » — page de présentation de l'entreprise (demande client, diapositive 8 « Inspiration landing page »).
 * Inspirée de visualpoet.in, luxurybusinessalgeria.com et jacobimages.com : accroche forte, récit, piliers de valeurs,
 * chiffres, offre en deux volets, mur de marques, fondateurs, couverture Algérie / Tunisie, contact complet.
 * Les chiffres (marques, produits, wilayas, gouvernorats) sont calculés en direct depuis la base.
 */
export default function Maison() {
  const { t } = useTranslation()
  const db = useDb()
  const s = db.settings
  const press = usePress()
  const brands = db.brands.filter((b) => b.active).length
  const products = new Set(db.products.filter((p) => p.active).map((p) => p.group || p.id)).size
  const wilayas = db.shippingRates.filter((r) => r.country === 'DZ' && r.active).length
  const govs = db.shippingRates.filter((r) => r.country === 'TN' && r.active).length
  useSeo({ title: `${t('maison.seoTitle')} | ${s.shopName}`, description: t('maison.heroSub') })

  const pillars = ['authenticity', 'modernity', 'transmission', 'closeness'] as const
  const figures = [
    { n: brands, label: t('maison.figBrands') },
    { n: products, label: t('maison.figProducts') },
    { n: wilayas, label: t('maison.figWilayas') },
    { n: govs, label: t('maison.figGovs') },
  ].filter((f) => f.n > 0)
  const fmt = (n: number) => n.toLocaleString('fr-FR').replace(/ | /g, ' ')

  return (
    <div className="home maison">
      {/* 1. Accroche plein écran : une phrase, une promesse, deux boutons */}
      <section className="mhero">
        <img className="mhero__img" src="/brand/hero-3.jpg" alt="" />
        <div className="container mhero__content">
          <span className="mhero__rule" aria-hidden="true" />
          <p className="kicker kicker--light">{t('maison.kicker')}</p>
          <h1 className="mhero__title">{t('maison.heroTitle')}</h1>
          <p className="mhero__sub">{t('maison.heroSub')}</p>
          <div className="mhero__cta">
            <MotionLink to="/shop" className="btn mbtn mbtn--light" {...press}>{t('maison.ctaShop')}</MotionLink>
            <MotionLink to="/contact" className="btn mbtn mbtn--ghost" {...press}>{t('maison.ctaContact')}</MotionLink>
          </div>
        </div>
        <div className="carousel__cue" aria-hidden="true"><span /></div>
      </section>

      {/* 2. Manifeste : grande phrase serif + récit en deux colonnes */}
      <Section className="container section mmanifest">
        <Reveal as="p" className="kicker" v={kicker}>{t('maison.storyKicker')}</Reveal>
        <div className="hhead__clip"><Reveal as="h2" className="mmanifest__title" v={line}>{t('maison.storyTitle')}</Reveal></div>
        <div className="mmanifest__cols">
          <Reveal as="p" v={tile}>{t('maison.story1')}</Reveal>
          <Reveal as="p" v={tile}>{t('maison.story2')}</Reveal>
        </div>
      </Section>

      {/* 3. Les quatre piliers de la maison */}
      <Section className="container section">
        <Reveal as="p" className="kicker" v={kicker}>{t('maison.pillarsKicker')}</Reveal>
        <div className="hhead__clip"><Reveal as="h2" className="section__title" v={line}>{t('maison.pillarsTitle')}</Reveal></div>
        <div className="mpillars">
          {pillars.map((k, i) => (
            <Reveal key={k} className="mpillar" v={tile}>
              <span className="mpillar__num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{t(`maison.p_${k}`)}</h3>
              <p>{t(`maison.p_${k}_t`)}</p>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* 4. Chiffres (bandeau bleu nuit) */}
      {figures.length > 0 && (
        <Section className="mfigures">
          <div className="container mfigures__row">
            {figures.map((f) => (
              <Reveal key={f.label} className="mfigure" v={zoom}>
                <strong>{fmt(f.n)}</strong>
                <span>{f.label}</span>
              </Reveal>
            ))}
          </div>
        </Section>
      )}

      {/* 5. Offre en deux volets */}
      <Section className="container section">
        <Reveal as="p" className="kicker" v={kicker}>{t('maison.offerKicker')}</Reveal>
        <div className="hhead__clip"><Reveal as="h2" className="section__title" v={line}>{t('maison.offerTitle')}</Reveal></div>
        <div className="moffer">
          {([['shop', '/uploads/categories/skincare.jpg', '/shop'], ['advice', '/uploads/categories/body.jpg', '/contact']] as const).map(([k, img, to]) => (
            <Reveal key={k} v={curtain}>
              <Link to={to} className="moffer__card">
                <img src={img} alt="" loading="lazy" />
                <span className="moffer__body">
                  <span className="moffer__tags">{t(`maison.o_${k}_tags`)}</span>
                  <span className="moffer__title">{t(`maison.o_${k}`)}</span>
                  <span className="moffer__text">{t(`maison.o_${k}_t`)}</span>
                  <span className="bnews__more">{t('home.newsMore')} <span aria-hidden="true">→</span></span>
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* 6. Mur de marques (défilement continu) */}
      <Section className="section mbrands">
        <div className="container">
          <Reveal as="p" className="kicker" v={kicker}>{t('maison.brandsKicker')}</Reveal>
          <div className="hhead__clip"><Reveal as="h2" className="section__title" v={line}>{t('maison.brandsTitle', { count: brands })}</Reveal></div>
        </div>
        <BrandsMarquee />
        <div className="container mbrands__more"><Link to="/brands" className="hlink">{t('maison.brandsAll')} <span aria-hidden="true">→</span></Link></div>
      </Section>

      {/* 7. Les fondateurs (équipe, avec bascule 3D des photos) */}
      <div className="mteam"><TeamSection flip /></div>

      {/* 8. Couverture Algérie / Tunisie */}
      <Section className="container section">
        <div className="mcover">
          <div className="mcover__text">
            <Reveal as="p" className="kicker" v={kicker}>{t('maison.coverKicker')}</Reveal>
            <Reveal as="h2" className="section__title" v={tile}>{t('maison.coverTitle')}</Reveal>
            <Reveal as="p" className="mcover__lead" v={tile}>{t('maison.coverText')}</Reveal>
          </div>
          <div className="mcover__zones">
            {([['dz', wilayas], ['tn', govs]] as const).map(([k, n], i) => (
              <Reveal key={k} className="mzone" v={tile} style={{ '--n': i } as CSSProperties}>
                <span className="mzone__flag" aria-hidden="true">{k === 'dz' ? 'DZ' : 'TN'}</span>
                <span><strong>{t(`maison.zone_${k}`)}</strong><small>{t(`maison.zone_${k}_t`, { count: n })}</small></span>
              </Reveal>
            ))}
            <Reveal className="mzone mzone--note" v={tile}>
              <span className="mzone__flag" aria-hidden="true">✦</span>
              <span><strong>{t('maison.zone_cod')}</strong><small>{t('maison.zone_cod_t')}</small></span>
            </Reveal>
          </div>
        </div>
      </Section>

      {/* 9. Contact complet : coordonnées + QR des réseaux */}
      <Section className="container section section--last">
        <Reveal className="mcontact" v={zoom}>
          <span className="news__glow" aria-hidden="true" />
          <div className="mcontact__text">
            <p className="kicker kicker--light">{t('maison.contactKicker')}</p>
            <h2>{t('maison.contactTitle')}</h2>
            <ul>
              {s.contactPhone && <li><a href={`tel:${s.contactPhone.replace(/\s/g, '')}`}>{s.contactPhone}</a></li>}
              {s.contactEmail && <li><a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></li>}
              {s.address && <li>{s.address}</li>}
            </ul>
            <MotionLink to="/contact" className="btn mbtn mbtn--gold" {...press}>{t('maison.ctaContact')}</MotionLink>
          </div>
          <div className="mcontact__qr"><SocialQr /></div>
        </Reveal>
      </Section>
    </div>
  )
}
