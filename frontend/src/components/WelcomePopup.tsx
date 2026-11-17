import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { subscribe_ } from '../db/store'
import { useLang } from '../hooks/useMoney'
import Icon from './Icon'
import './WelcomePopup.css'

const KEY = 'baia-welcome-seen'

/** Popup CRM : offre de bienvenue affichée une seule fois, à la 1ère visite. */
export default function WelcomePopup() {
  const { t } = useTranslation()
  const { lang } = useLang()
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [mailSent, setMailSent] = useState(false)
  const [code, setCode] = useState('')

  useEffect(() => {
    let seen = false
    try {
      seen = localStorage.getItem(KEY) === '1'
    } catch {
      /* ignore */
    }
    if (seen) return
    const id = setTimeout(() => setOpen(true), 2500)
    return () => clearTimeout(id)
  }, [])

  const close = () => {
    setOpen(false)
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget as HTMLFormElement).get('email') ?? '')
    setBusy(true); setErr(null)
    const r = await subscribe_(email, 'popup', lang)
    setBusy(false)
    if (!r.ok) return setErr(r.error ?? t('popup.errorEmail'))
    setMailSent(r.emailSent)
    setCode(r.code ?? '')
    setDone(true)
    try { localStorage.setItem(KEY, '1') } catch { /* ignore */ }
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="welcome-title" onClick={close}>
      <div className="modal__box" onClick={(e) => e.stopPropagation()}>
        <button className="modal__close icon-btn" onClick={close} aria-label={t('common.close')}><Icon name="close" /></button>
        <img className="modal__img" src="/brand/hero-3.jpg" alt="" />
        <div className="modal__body">
          <h2 id="welcome-title">{t('popup.title')}</h2>
          {done ? (
            <>
              <p>{t('popup.done')}</p>
              <strong className="modal__code">{code}</strong>
              <p className="modal__small">{mailSent ? t('popup.mailSent') : t('popup.doneText')}</p>
              <button className="btn btn-primary btn-block" onClick={close}>{t('common.close')}</button>
            </>
          ) : (
            <form onSubmit={submit}>
              <p>{t('popup.text')}</p>
              <input name="email" type="email" required placeholder={t('popup.placeholder')} aria-label={t('popup.placeholder')} />
              {err && <p className="err" role="alert">{err}</p>}
              <button className="btn btn-accent btn-block" type="submit" disabled={busy}>{t('popup.cta')}</button>
              <button type="button" className="modal__no" onClick={close}>{t('popup.no')}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
