import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export default function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  const { t } = useTranslation()
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <Link to="/">{t('common.home')}</Link>
      {items.map((it, i) => (
        <span key={i} style={{ display: 'inline-flex', gap: 6 }}>
          <span aria-hidden="true">/</span>
          {it.to ? <Link to={it.to}>{it.label}</Link> : <span aria-current="page">{it.label}</span>}
        </span>
      ))}
    </nav>
  )
}
