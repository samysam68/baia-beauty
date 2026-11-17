import { type ElementType, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useScroll, useTransform, type Variants } from 'motion/react'
import { Link } from 'react-router-dom'
import { useHome } from '../hooks/useHome'

/*
 * Mouvement de la page d'accueil (Framer Motion) — reprise fidèle de la maquette baia-beauty-motion.html :
 *  - une seule courbe d'atterrissage [0.16, 1, 0.3, 1] et une seule durée (950 ms) pour toutes les révélations ;
 *  - révélations bi-directionnelles : elles rejouent en remontant comme en descendant ;
 *  - cascade de 80 ms entre les éléments d'une même section, après 150 ms d'anticipation ;
 *  - micro-interactions : soulèvement au survol, enfoncement au clic, retour élastique.
 * Rien ici ne change la mise en page : uniquement opacité, transform et clip-path.
 */

export const EASE = [0.2, 0.7, 0.2, 1] as const        // courbe historique du design
export const EASE_CLEAN = [0.16, 1, 0.3, 1] as const   // sortie longue, sans rebond
export const SOFT = [0.34, 1.4, 0.64, 1] as const      // retour élastique des micro-interactions

/**
 * true = on anime. L'interrupteur « Animations » du back-office (Page d'accueil) est le MAÎTRE :
 * quand il est activé, les animations s'affichent pour tout le monde, même si Windows/macOS
 * a « réduire les animations » activé (choix assumé du client pour une page d'accueil vivante).
 */
export function useMotionOk(): boolean {
  const { home } = useHome()
  return home.animations
}

/** Lecture hors React (bascule de thème, etc.) : animations coupées par le back-office ? */
export const motionOff = () => document.documentElement.classList.contains('no-anim')

/* ---- Révélations : un seul geste, un décalage vertical raffiné ---- */
const reveal = (y: number | string): Variants => ({
  hidden: { opacity: 0, y },
  show: { opacity: 1, y: typeof y === 'string' ? '0%' : 0, transition: { duration: 0.95, ease: EASE_CLEAN } },
})
export const kicker = reveal(12)   // intitulés, avantages, en-têtes
export const tile = reveal(18)     // tuiles, textes, cartes
export const zoom = reveal(16)     // vignettes sociales, newsletter
export const line = reveal('105%') // grand titre qui « sort » de sa ligne (conteneur overflow:hidden)
/** Rideau : l'image se dévoile de haut en bas. */
export const curtain: Variants = {
  hidden: { opacity: 0, clipPath: 'inset(0 0 100% 0)' },
  show: { opacity: 1, clipPath: 'inset(0 0 0% 0)', transition: { duration: 0.95, ease: EASE_CLEAN } },
}

/** Cascade d'une section : 150 ms d'anticipation puis 80 ms entre chaque élément. */
const cascade: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.15 } } }
/** Bi-directionnel (once: false) : la section se rejoue quand elle ressort puis revient dans l'écran. */
const VIEW = { once: false, amount: 'some', margin: '-30px 0px -30px 0px' } as const

type Tag = 'div' | 'section' | 'ul' | 'li' | 'p' | 'h2' | 'a' | 'span' | 'form'
type Common = { as?: Tag; className?: string; children?: ReactNode; [k: string]: unknown }

/** Section : déclenche la cascade de ses <Reveal> quand elle entre dans l'écran (et la rejoue). */
export function Section({ as = 'section', children, ...rest }: Common) {
  const ok = useMotionOk()
  const Plain = as as ElementType
  if (!ok) return <Plain {...rest}>{children}</Plain>
  const M = motion[as] as ElementType
  return <M {...rest} variants={cascade} initial="hidden" whileInView="show" viewport={VIEW}>{children}</M>
}

/** Élément révélé par la cascade de sa <Section> (kicker / tile / zoom / line / curtain). */
export function Reveal({ as = 'div', v = tile, children, ...rest }: Common & { v?: Variants }) {
  const ok = useMotionOk()
  const Plain = as as ElementType
  if (!ok) return <Plain {...rest}>{children}</Plain>
  const M = motion[as] as ElementType
  return <M {...rest} variants={v}>{children}</M>
}

/** Micro-interaction des boutons : soulèvement de 2 px au survol, enfoncement au clic, retour élastique. */
export function usePress(lift = -2) {
  const ok = useMotionOk()
  return ok
    ? {
        whileHover: { y: lift, transition: { duration: 0.3, ease: EASE } },
        whileTap: { scale: 0.96, transition: { duration: 0.12, ease: 'easeOut' as const } },
        transition: { duration: 0.3, ease: SOFT },
      }
    : {}
}

export const MotionLink = motion.create(Link)

/** Parallaxe du hero : il glisse de 0 à 90 px pendant qu'on le fait défiler hors de l'écran. */
export function useHeroParallax() {
  const { scrollY } = useScroll()
  const y = useTransform(scrollY, (v) => {
    const h = Math.max(1, document.querySelector<HTMLElement>('.home__hero')?.offsetHeight ?? 700)
    return Math.min(1, Math.max(0, v / h)) * 90
  })
  return { y }
}

/** Petite pulsation (favori) : [1 → 1,26 → 0,94 → 1] en 500 ms. */
export function pulse(el: Element) {
  if (motionOff()) return
  animate(el, { scale: [1, 1.26, 0.94, 1] }, { duration: 0.5, ease: EASE })
}

/** Refus doux (champ invalide) : petit tremblement horizontal. */
export function shake(el: Element) {
  if (motionOff()) return
  animate(el, { x: [0, -8, 8, -5, 5, 0] }, { duration: 0.45, ease: 'easeInOut' })
}

export { AnimatePresence, animate, motion }
