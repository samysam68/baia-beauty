import { useTranslation } from 'react-i18next'
import Crumbs from '../components/Crumbs'
import { useDb } from '../db/store'
import { useLang } from '../hooks/useMoney'
import { useSeo } from '../seo'
import './Team.css'

export default function TeamPage() {
  const { t } = useTranslation()
  const { tr } = useLang()
  const db = useDb()
  const shop = db.seo?.siteName || db.settings.shopName
  const members = db.team.filter((m) => m.active).sort((a, b) => a.order - b.order)
  useSeo({ title: `${t('team.title')} | ${shop}`, description: t('team.sub'), noindex: members.length === 0 })
  return (
    <div className="container page">
      <Crumbs items={[{ label: t('team.title') }]} />
      <h1 className="page__title">{t('team.title')}</h1>
      <p className="team__sub">{t('team.sub')}</p>
      <ul className="team">
        {members.map((m) => (
          <li key={m.id} className="team__card">
            {m.img ? <img className="team__photo" src={m.img} alt={m.name} loading="lazy" /> : <div className="team__photo team__photo--empty" aria-hidden="true">{m.name.slice(0, 1)}</div>}
            <h2 className="team__name">{m.name}</h2>
            {tr(m.role) && <p className="team__role">{tr(m.role)}</p>}
            {tr(m.bio) && <p className="team__bio">{tr(m.bio)}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}
