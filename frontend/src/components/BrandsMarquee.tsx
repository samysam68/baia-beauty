import { Link } from 'react-router-dom'
import { useDb } from '../db/store'

/**
 * Bandeau de marques qui défile en continu (pause au survol). Le contenu est doublé
 * pour une boucle sans coupure. Le défilement est coupé via la classe html.no-anim
 * (Back-office → Page d'accueil → Animations).
 */
export default function BrandsMarquee() {
  const db = useDb()
  const brands = db.brands.filter((b) => b.active)
  if (brands.length < 3) return null
  const row = (k: string, hidden: boolean) => (
    <ul className="marquee__row" key={k} aria-hidden={hidden || undefined}>
      {brands.map((b) => (
        <li key={b.id}>
          <Link to={`/b/${b.id}`} tabIndex={hidden ? -1 : 0}>{b.name}</Link>
          <i aria-hidden="true">✦</i>
        </li>
      ))}
    </ul>
  )
  return (
    <div className="marquee" aria-label="Marques">
      <div className="marquee__track">{row('a', false)}{row('b', true)}</div>
    </div>
  )
}
