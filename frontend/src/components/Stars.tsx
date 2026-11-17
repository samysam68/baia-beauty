import { useTranslation } from 'react-i18next'

export default function Stars({ value, count }: { value: number; count?: number }) {
  const { t } = useTranslation()
  const pct = Math.max(0, Math.min(100, (value / 5) * 100))
  return (
    <span className="stars" role="img" aria-label={t('product.ratingLabel', { n: value })}>
      <span className="stars__base" aria-hidden="true">★★★★★<span className="stars__fill" style={{ width: `${pct}%` }}>★★★★★</span></span>
      {count !== undefined && <span className="stars__count">({count})</span>}
    </span>
  )
}
