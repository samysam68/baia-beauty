import { useTranslation } from 'react-i18next'
import Logo from '../components/Logo'
import { useDb } from '../db/store'
import { useSeo } from '../seo'
import './Socials.css'

/* Icônes simples (trait) des réseaux */
const ICONS: Record<string, string> = {
  instagram: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm5.5-1.5h.01',
  tiktok: 'M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.4 2.6 2 4.2 5 4.5',
  facebook: 'M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H16V3z',
}

/**
 * Page « Suivez-nous » ouverte par le QR code unique (pied de page, page Contact) :
 * les liens Instagram, TikTok et Facebook saisis dans Back-office → Paramètres.
 */
export default function Socials() {
  const { t } = useTranslation()
  const s = useDb().settings
  const nets = [
    { key: 'instagram', label: 'Instagram', url: s.instagram },
    { key: 'tiktok', label: 'TikTok', url: s.tiktok },
    { key: 'facebook', label: 'Facebook', url: s.facebook },
  ].filter((n) => /^https?:\/\//.test(n.url ?? ''))
  useSeo({ title: `${t('social.title')} | ${s.shopName}`, description: t('social.sub') })

  return (
    <div className="container page socials">
      <div className="socials__card">
        <Logo tone="marine" height={56} tagline />
        <span className="socials__rule" aria-hidden="true" />
        <h1 className="socials__title">{t('social.title')}</h1>
        <p className="socials__sub">{t('social.sub')}</p>
        <div className="socials__list">
          {nets.map((n) => (
            <a key={n.key} className={`socials__btn socials__btn--${n.key}`} href={n.url} target="_blank" rel="noreferrer">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[n.key]} /></svg>
              <span>{n.label}</span>
              <i aria-hidden="true">→</i>
            </a>
          ))}
        </div>
      </div>
    </div>
  )
}
