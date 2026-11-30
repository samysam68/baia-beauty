import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Crumbs from '../components/Crumbs'
import { ApiError } from '../api'
import { sendContact, useDb } from '../db/store'
import { useLang } from '../hooks/useMoney'
import TeamSection from '../components/TeamSection'
import SocialQr from '../components/SocialQr'
import { useSeo } from '../seo'
import './Content.css'

const paras = (s: string) => s.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean)

function useCms(key: 'about' | 'contact') {
  const db = useDb()
  const { tr } = useLang()
  const page = db.pages.find((p) => p.key === key)
  return { page, title: page ? tr(page.title) : '', body: page ? tr(page.body) : '', shop: db.seo?.siteName || db.settings.shopName }
}

export function AboutPage() {
  const { t } = useTranslation()
  const { page, title, body, shop } = useCms('about')
  useSeo({ title: `${title || t('footer.aboutUs')} | ${shop}`, description: body.slice(0, 155), noindex: !page })
  return (
    <div className="container page cms cms--about">
      <Crumbs items={[{ label: title || t('footer.aboutUs') }]} />
      <h1 className="page__title">{title || t('footer.aboutUs')}</h1>
      <div className="cms__body">
        {page?.img && <img className="cms__img" src={page.img} alt="" />}
        {paras(body).map((p, i) => <p key={i}>{p}</p>)}
        <div className="btn-row" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <Link to="/shop" className="btn btn-primary">{t('about.cta')}</Link>
          <Link to="/maison" className="btn chip">{t('maison.seoTitle')} →</Link>
        </div>
      </div>
      <TeamSection showLink />
    </div>
  )
}

export function FaqPage() {
  const { t } = useTranslation()
  const { tr } = useLang()
  const db = useDb()
  const shop = db.seo?.siteName || db.settings.shopName
  const items = db.faqs.filter((f) => f.active).sort((a, b) => a.order - b.order)
  const [open, setOpen] = useState<number | null>(items[0]?.id ?? null)
  useSeo({
    title: `${t('faq.title')} | ${shop}`, description: items.slice(0, 3).map((f) => tr(f.question)).join(' · ').slice(0, 155),
    jsonLd: { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items.map((f) => ({ '@type': 'Question', name: tr(f.question), acceptedAnswer: { '@type': 'Answer', text: tr(f.answer) } })) },
  })
  return (
    <div className="container page cms">
      <Crumbs items={[{ label: t('faq.title') }]} />
      <h1 className="page__title">{t('faq.title')}</h1>
      <div className="faq">
        {items.map((f) => (
          <details key={f.id} className="faq__item" open={open === f.id} onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) setOpen(f.id) }}>
            <summary>{tr(f.question)}</summary>
            <div>{paras(tr(f.answer)).map((p, i) => <p key={i}>{p}</p>)}</div>
          </details>
        ))}
      </div>
      <p className="faq__more">{t('faq.still')} <Link to="/contact">{t('faq.cta')}</Link></p>
    </div>
  )
}

export function ContactPage() {
  const { t } = useTranslation()
  const db = useDb()
  const { page, title, body, shop } = useCms('contact')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [fail, setFail] = useState<string | null>(null)
  useSeo({
    title: `${title || t('contact.title')} | ${shop}`, description: body.slice(0, 155), noindex: !page,
    jsonLd: { '@context': 'https://schema.org', '@type': 'ContactPage', name: title || t('contact.title'), url: location.href },
  })
  const s = db.settings

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setErrs({}); setFail(null)
    try {
      await sendContact({ name: String(f.get('name')), email: String(f.get('email')), phone: String(f.get('phone') ?? ''), subject: String(f.get('subject')), message: String(f.get('message')), website: String(f.get('website') ?? '') })
      setDone(true)
    } catch (err) {
      if (err instanceof ApiError) { setErrs(err.errors); setFail(Object.keys(err.errors).length ? t('contact.error') : err.message) } else setFail(t('contact.error'))
    } finally { setBusy(false) }
  }
  const E = (k: string) => errs[k] && <span className="err" role="alert">{errs[k]}</span>

  return (
    <div className="container page cms">
      <Crumbs items={[{ label: title || t('contact.title') }]} />
      <h1 className="page__title">{title || t('contact.title')}</h1>
      <div className="contact">
        <section className="card contact__form">
          {paras(body).map((p, i) => <p key={i} className="contact__intro">{p}</p>)}
          {done ? <p className="contact__ok" role="status">{t('contact.sent')}</p> : (
            <form onSubmit={onSubmit} noValidate>
              <div className="co__two">
                <label className="field"><span>{t('contact.name')} *</span><input name="name" required maxLength={120} autoComplete="name" aria-invalid={!!errs.name} />{E('name')}</label>
                <label className="field"><span>{t('contact.email')} *</span><input name="email" type="email" required maxLength={190} autoComplete="email" aria-invalid={!!errs.email} />{E('email')}</label>
              </div>
              <div className="co__two">
                <label className="field"><span>{t('contact.phone')}</span><input name="phone" type="tel" maxLength={20} autoComplete="tel" aria-invalid={!!errs.phone} />{E('phone')}</label>
                <label className="field"><span>{t('contact.subject')} *</span><input name="subject" required maxLength={190} aria-invalid={!!errs.subject} />{E('subject')}</label>
              </div>
              <label className="field"><span>{t('contact.message')} *</span><textarea name="message" rows={6} required minLength={10} maxLength={3000} aria-invalid={!!errs.message} />{E('message')}</label>
              <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hp" />
              {fail && <p className="err" role="alert">{fail}</p>}
              <button className="btn btn-primary" type="submit" disabled={busy}>{t('contact.send')}</button>
            </form>
          )}
        </section>
        <aside className="card contact__info">
          <h2>{t('contact.infoTitle')}</h2>
          <ul>
            {s.contactPhone && <li><b>☎</b> <a href={`tel:${s.contactPhone.replace(/\s/g, '')}`}>{s.contactPhone}</a></li>}
            {s.contactEmail && <li><b>✉</b> <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a></li>}
            {s.address && <li><b>⌖</b> {s.address}</li>}
          </ul>
          <h3>{t('contact.follow')}</h3>
          <p className="contact__social">
            <a href={s.instagram} target="_blank" rel="noreferrer">Instagram</a> · <a href={s.tiktok} target="_blank" rel="noreferrer">TikTok</a> · <a href={s.facebook} target="_blank" rel="noreferrer">Facebook</a>
          </p>
          <SocialQr />
        </aside>
      </div>
    </div>
  )
}
