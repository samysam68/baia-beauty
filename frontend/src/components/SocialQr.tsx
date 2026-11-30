import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDb } from '../db/store'

/** Adresse de la page « Suivez-nous » (/reseaux) : adresse publique du site (Paramètres → SEO) sinon l'adresse actuelle. */
export function socialsUrl(siteUrl: string) {
  const base = (/^https?:\/\//.test(siteUrl ?? '') ? siteUrl : location.origin).replace(/\/+$/, '')
  return `${base}/reseaux`
}

/**
 * UN seul QR code pour tous les réseaux : il ouvre la page /reseaux, qui affiche les liens Instagram, TikTok et Facebook
 * (saisis dans Back-office → Paramètres). `variant="footer"` : version compacte pour le pied de page.
 */
export default function SocialQr({ variant = 'card' }: { variant?: 'card' | 'footer' }) {
  const { t } = useTranslation()
  const s = useDb().settings
  const url = socialsUrl(s.siteUrl)
  const [code, setCode] = useState('')

  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#172e48', light: '#ffffff' } })
      .then((d) => { if (alive) setCode(d) })
      .catch(() => undefined)
    return () => { alive = false }
  }, [url])

  return (
    <Link to="/reseaux" className={`sqr sqr--${variant}`} aria-label={t('social.title')}>
      <span className="sqr__box">
        {code ? <img src={code} alt={t('social.qrAlt')} width={variant === 'footer' ? 112 : 150} height={variant === 'footer' ? 112 : 150} /> : <span className="sqr__ph" aria-hidden="true" />}
      </span>
      <span className="sqr__hint">{t('contact.scan')}</span>
      <span className="sqr__nets">Instagram · TikTok · Facebook</span>
    </Link>
  )
}
