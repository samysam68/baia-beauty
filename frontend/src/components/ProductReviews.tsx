import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api, ApiError } from '../api'
import type { Product } from '../db/types'
import { useStore } from '../hooks/useStore'
import Stars from './Stars'
import './ProductReviews.css'

interface Review { id: number; author: string; rating: number; title: string | null; comment: string; verified: boolean; date: string }
interface Summary { count: number; average: number; distribution: Record<string, number> }

/** Avis clients réels (base de données) : lecture publique, dépôt réservé aux clients connectés, modération par l'équipe. */
export default function ProductReviews({ product }: { product: Product }) {
  const { t, i18n } = useTranslation()
  const { user } = useStore()
  const [data, setData] = useState<{ reviews: Review[]; summary: Summary } | null>(null)
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => api<{ reviews: Review[]; summary: Summary }>('GET', `/api/products/${product.id}/reviews`).then(setData).catch(() => setData({ reviews: [], summary: { count: 0, average: 0, distribution: {} } })), [product.id])
  useEffect(() => { void load() }, [load])

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true); setErrors({})
    try {
      await api('POST', `/api/products/${product.id}/reviews`, { rating, title: f.get('title'), comment: f.get('comment'), lang: i18n.resolvedLanguage })
      setSent(true); setOpen(false); setRating(0)
    } catch (err) {
      if (err instanceof ApiError) setErrors(Object.keys(err.errors).length ? err.errors : { _: err.message })
    } finally { setBusy(false) }
  }

  const s = data?.summary
  const dateFmt = (iso: string) => new Date(iso).toLocaleDateString(i18n.resolvedLanguage === 'ar' ? 'ar-DZ-u-nu-latn' : i18n.resolvedLanguage, { year: 'numeric', month: 'short', day: 'numeric' })

  return (
    <section className="section" id="reviews">
      <div className="section__head">
        <h2 className="section__title">{t('product.reviewsTitle')}</h2>
        {user ? <button className="btn chip" onClick={() => { setOpen((o) => !o); setSent(false) }}>{t('product.writeReview')}</button>
          : <Link className="btn chip" to="/account">{t('product.reviewLogin')}</Link>}
      </div>

      {sent && <p className="rv__ok" role="status">{t('product.reviewThanks')}</p>}

      {open && (
        <form className="card rv__form" onSubmit={submit} noValidate>
          <div className="rv__rate" role="radiogroup" aria-label={t('product.yourRating')}>
            <span>{t('product.yourRating')}</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button type="button" key={n} role="radio" aria-checked={rating === n} aria-label={`${n}/5`} className={n <= rating ? 'is-on' : ''} onClick={() => setRating(n)}>★</button>
            ))}
          </div>
          {errors.rating && <p className="err" role="alert">{errors.rating}</p>}
          <label className="field"><span>{t('product.reviewTitle')}</span><input name="title" maxLength={120} /></label>
          <label className="field"><span>{t('product.reviewText')} *</span><textarea name="comment" rows={4} maxLength={1500} />{errors.comment && <span className="err" role="alert">{errors.comment}</span>}</label>
          {errors._ && <p className="err" role="alert">{errors._}</p>}
          <button className="btn btn-primary" type="submit" disabled={busy}>{t('product.sendReview')}</button>
        </form>
      )}

      <div className="reviews">
        <div className="reviews__score">
          <strong>{s && s.count ? s.average.toFixed(1) : '—'}</strong>
          <Stars value={s?.average ?? 0} />
          <span>{t('product.reviews', { count: s?.count ?? 0 })}</span>
          {s && s.count > 0 && (
            <ul className="rv__dist" aria-label="Distribution">
              {[5, 4, 3, 2, 1].map((n) => (
                <li key={n}><span>{n}★</span><i><b style={{ width: `${((s.distribution[n] ?? 0) / s.count) * 100}%` }} /></i><span>{s.distribution[n] ?? 0}</span></li>
              ))}
            </ul>
          )}
        </div>
        <ul className="reviews__list">
          {data && data.reviews.length === 0 && <li className="muted">{t('product.noReviews')}</li>}
          {data?.reviews.slice(0, 8).map((r) => (
            <li key={r.id} className="review">
              <span className="review__avatar" aria-hidden="true">{r.author.slice(0, 1)}</span>
              <div>
                <div className="review__head"><strong>{r.author}</strong><Stars value={r.rating} />{r.verified && <small className="rv__verified">✓ {t('product.verified')}</small>}<small>{dateFmt(r.date)}</small></div>
                {r.title && <p className="rv__title">{r.title}</p>}
                <p>{r.comment}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
