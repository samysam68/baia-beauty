import { useTranslation } from 'react-i18next'
import type { Lang, L3 } from '../data/mock'

/** Formate un montant avec la devise (DZD pour l'instant). */
export function useMoney() {
  const { t, i18n } = useTranslation()
  return (n: number) =>
    `${new Intl.NumberFormat(i18n.language === 'ar' ? 'ar-DZ-u-nu-latn' : i18n.language).format(n)} ${t('currency')}`
}

/** Langue courante + sélecteur de texte localisé (fr/en/ar). */
export function useLang() {
  const { i18n } = useTranslation()
  const lang = (['fr', 'en', 'ar'].includes(i18n.resolvedLanguage ?? '') ? i18n.resolvedLanguage : 'fr') as Lang
  return { lang, tr: (l: L3) => l[lang] }
}
