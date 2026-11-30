import { useDb } from '../db/store'
import type { HomeContent, L3 } from '../db/types'
import { useLang } from './useMoney'

export const EMPTY_L3: L3 = { fr: '', en: '', ar: '' }
const l = () => ({ ...EMPTY_L3 })
export const EMPTY_HOME: HomeContent = {
  animations: true,
  announce: { enabled: true, text: l() },
  usps: [{ title: l(), text: l() }, { title: l(), text: l() }, { title: l(), text: l() }],
  categoriesTitle: l(),
  concept: { eyebrow: '', title: l(), text: l(), cta: l(), img: '' },
  weekPickTitle: l(),
  newsTitle: l(),
  brandMonth: { title: l(), text: l(), cta: l() },
  socialTitle: l(),
  newsletter: { title: l(), text: l(), cta: l() },
  footer: { about: l(), pay: l() },
}

/** Contenu de la page d'accueil + `pick(valeurEditée, texteParDéfaut)` : le texte saisi dans la langue courante, sinon le texte par défaut du site. */
export function useHome() {
  const db = useDb()
  const { tr } = useLang()
  const home: HomeContent = { ...EMPTY_HOME, ...(db.home ?? {}) }
  const pick = (v: L3 | undefined, fallback: string) => (v && tr(v).trim() ? tr(v) : fallback)
  return { home, pick }
}
