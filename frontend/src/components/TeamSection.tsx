import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useDb } from '../db/store'
import { useLang } from '../hooks/useMoney'
import Reveal from './Reveal'
import '../pages/Team.css'

/** Aperçu de l'équipe (accueil, À propos) avec lien vers la page complète. Masqué s'il n'y a aucun membre visible. */
/** `flip` (accueil) : la photo se retourne au survol et montre le nom et le rôle au dos. */
export default function TeamSection({ showLink = true, flip = false }: { showLink?: boolean; flip?: boolean }) {
  const { t } = useTranslation()
  const { tr } = useLang()
  const members = useDb().team.filter((m) => m.active).sort((a, b) => a.order - b.order)
  if (members.length === 0) return null
  return (
    <Reveal as="section" className="container section teamsec">
      <div className="section__head">
        <h2 className="section__title">{t('team.title')}</h2>
        {showLink && <Link to="/team" className="link-accent">{t('team.see')}</Link>}
      </div>
      <p className="team__sub">{t('team.sub')}</p>
      <ul className="team team--compact">
        {members.map((m, n) => (
          <li key={m.id} className="team__card" style={{ '--n': n } as CSSProperties}>
            <Link to="/team" aria-label={m.name}>
              {m.img && flip ? (
                <span className="flip">
                  <img className="team__photo flip__face--front" src={m.img} alt={m.name} loading="lazy" />
                  <span className="flip__face--back" aria-hidden="true">
                    <span className="flip__title">{m.name}</span>
                    {tr(m.role) && <span className="flip__meta">{tr(m.role)}</span>}
                  </span>
                </span>
              ) : m.img ? <img className="team__photo" src={m.img} alt={m.name} loading="lazy" /> : <div className="team__photo team__photo--empty" aria-hidden="true">{m.name.slice(0, 1)}</div>}
            </Link>
            <h3 className="team__name">{m.name}</h3>
            {tr(m.role) && <p className="team__role">{tr(m.role)}</p>}
          </li>
        ))}
      </ul>
    </Reveal>
  )
}
