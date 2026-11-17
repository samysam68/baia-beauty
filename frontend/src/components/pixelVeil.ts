import { animate } from 'motion/react'

/*
 * Voile de pixels (maquette baia-beauty-motion.html) : au changement de thème, 144 cases
 * (16 × 9) montent en vague diagonale, le thème bascule une fois l'écran couvert (1,2 s),
 * puis les cases se retirent. Cases noires vers la nuit, ivoire vers le jour.
 * Coupé si le superadmin a désactivé les animations (html.no-anim) : bascule immédiate.
 */
const COLS = 16
const ROWS = 9
const WAVE = 620 // décalage max de la vague (ms)
let layer: HTMLDivElement | null = null
let run = 0

function getLayer() {
  if (layer) return layer
  layer = document.createElement('div')
  layer.className = 'pixelveil'
  layer.setAttribute('aria-hidden', 'true')
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement('i')
      cell.style.setProperty('--d', `${Math.round(((c + r) / (COLS + ROWS - 2)) * WAVE)}ms`)
      layer.appendChild(cell)
    }
  }
  document.body.appendChild(layer)
  return layer
}

/** Lance le voile puis appelle `commit` (le vrai changement de thème) quand l'écran est couvert. */
export function pixelVeil(nextTheme: 'light' | 'dark', commit: () => void, glyph?: Element | null) {
  const root = document.documentElement
  if (root.classList.contains('no-anim')) { commit(); return }
  const el = getLayer()
  const ivory = getComputedStyle(root).getPropertyValue('--ivory').trim() || '#fbf8f3'
  el.style.setProperty('--pixel', nextTheme === 'dark' ? '#000' : ivory)
  el.classList.remove('is-on')
  void el.offsetWidth // relance l'animation des cases
  el.classList.add('is-on')
  const me = ++run
  window.setTimeout(() => { if (me === run) commit() }, 1200)
  window.setTimeout(() => { if (me === run) el.classList.remove('is-on') }, 2700)
  if (glyph) animate(glyph, { rotate: [0, 180] }, { duration: 2, ease: [0.16, 1, 0.3, 1] })
}
