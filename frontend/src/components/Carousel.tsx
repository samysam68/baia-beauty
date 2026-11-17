import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLang } from '../hooks/useMoney'
import { useDb } from '../db/store'
import Icon from './Icon'
import './Carousel.css'

const SLIDE_MS = 5500
/** Le changement de slide se fait rideau fermé (880 ms), le voile se retire à 2250 ms. */
const SWAP_AT = 880
const VEIL_END = 2250

/* Transition « crème & encre liquide » : 32 gouttes qui s'épanouissent depuis l'impact central,
   fusionnent (filtre SVG « goo ») et inondent la surface avant de se dissiper. x / y en %, s = taille (px), d = délai (ms). */
const DROPS: { x: number; y: number; s: number; d: number }[] = [
  { x: 50, y: 46, s: 540, d: 0 }, { x: 44, y: 40, s: 480, d: 30 }, { x: 56, y: 50, s: 490, d: 40 }, { x: 50, y: 28, s: 460, d: 60 }, { x: 50, y: 64, s: 470, d: 60 },
  { x: 34, y: 36, s: 480, d: 80 }, { x: 66, y: 38, s: 490, d: 90 }, { x: 36, y: 60, s: 470, d: 100 }, { x: 64, y: 62, s: 480, d: 110 }, { x: 50, y: 12, s: 440, d: 110 }, { x: 50, y: 84, s: 450, d: 120 },
  { x: 22, y: 24, s: 450, d: 130 }, { x: 78, y: 26, s: 460, d: 140 }, { x: 20, y: 50, s: 460, d: 140 }, { x: 80, y: 52, s: 450, d: 150 }, { x: 24, y: 74, s: 440, d: 160 }, { x: 76, y: 76, s: 450, d: 170 },
  { x: 8, y: 10, s: 400, d: 180 }, { x: 92, y: 12, s: 410, d: 190 }, { x: 6, y: 50, s: 420, d: 200 }, { x: 94, y: 50, s: 410, d: 210 }, { x: 8, y: 90, s: 400, d: 220 }, { x: 92, y: 88, s: 410, d: 230 },
  { x: 32, y: 92, s: 440, d: 210 }, { x: 68, y: 92, s: 430, d: 220 }, { x: 30, y: 8, s: 420, d: 180 }, { x: 70, y: 8, s: 430, d: 190 },
  { x: 44, y: 20, s: 200, d: 70 }, { x: 58, y: 22, s: 210, d: 80 }, { x: 40, y: 72, s: 200, d: 90 }, { x: 60, y: 74, s: 210, d: 100 }, { x: 28, y: 48, s: 190, d: 120 },
]

export default function Carousel() {
  useTranslation()
  const { tr } = useLang()
  const db = useDb()
  const HERO_SLIDES = db.heroSlides.filter((h) => h.active).sort((a, b) => a.order - b.order)
  const n = Math.max(1, HERO_SLIDES.length)
  // animations activées dans le back-office (indépendant du réglage Windows) : vidéo, défilement auto, voile
  const anim = !!db.home?.animations

  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const [veil, setVeil] = useState(false)
  const switching = useRef(false)
  const timers = useRef<number[]>([])
  const remaining = useRef(SLIDE_MS)
  const startedAt = useRef(0)
  const auto = useRef<number | undefined>(undefined)

  /** Va à la slide `next` : à couvert sous le voile d'encre, ou directement si les animations sont coupées. */
  const go = useCallback((next: number) => {
    const target = (next + n) % n
    if (target === i) return
    if (!anim) { setI(target); return }
    if (switching.current) return
    switching.current = true
    setVeil(true)
    timers.current.push(window.setTimeout(() => setI(target), SWAP_AT))
    timers.current.push(window.setTimeout(() => { switching.current = false; setVeil(false) }, VEIL_END))
  }, [i, n, anim])

  // nettoyage des minuteries au démontage
  useEffect(() => () => { timers.current.forEach(clearTimeout); clearTimeout(auto.current) }, [])

  // défilement automatique : 5,5 s par slide, reprise du temps restant après une pause
  useEffect(() => { remaining.current = SLIDE_MS }, [i])
  useEffect(() => {
    clearTimeout(auto.current)
    if (!anim || paused || n < 2) return
    startedAt.current = performance.now()
    auto.current = window.setTimeout(() => go(i + 1), remaining.current)
    return () => {
      clearTimeout(auto.current)
      remaining.current = Math.max(250, remaining.current - (performance.now() - startedAt.current))
    }
  }, [i, paused, anim, n, go])

  // onglet caché : pause
  useEffect(() => {
    const onVis = () => setPaused(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1) }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1) }
  }

  if (HERO_SLIDES.length === 0) return null
  return (
    <section className="carousel" aria-roledescription="carousel" onKeyDown={onKey}
      onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      {/* filtre « goo » : fait fusionner les gouttes comme un liquide */}
      <svg width="0" height="0" className="ink-filter-defs" aria-hidden="true">
        <defs>
          <filter id="ink-liquid-goo" colorInterpolationFilters="sRGB" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="22" result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 38 -12" result="goo" />
            <feBlend in="SourceGraphic" in2="goo" />
          </filter>
        </defs>
      </svg>

      {HERO_SLIDES.map((s, idx) => (
        <div key={s.id} className={`slide${idx === i ? ' is-active' : ''}`} aria-hidden={idx !== i}>
          {s.video && idx === i && anim
            ? <video className="slide__video" src={s.video} poster={s.img} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
            : <img src={s.img} alt="" />}
          <div className="container slide__content">
            <span className="slide__rule" aria-hidden="true" />
            <h1 className="slide__title">{tr(s.title)}</h1>
            <p className="slide__text">{tr(s.text)}</p>
            <Link to={s.to} className="btn btn-primary" tabIndex={idx === i ? 0 : -1}>{tr(s.cta)}</Link>
          </div>
        </div>
      ))}
      <div className="carousel__glow" aria-hidden="true"><span /><span /><span /></div>
      <div className="carousel__sparkles" aria-hidden="true">{Array.from({ length: 12 }, (_, k) => <i key={k} style={{ '--k': k } as CSSProperties} />)}</div>

      {/* voile crème & encre liquide entre deux slides */}
      <div className={`carousel__veil${veil ? ' is-run' : ''}`} aria-hidden="true">
        <div className="carousel__veil-fill" />
        <div className="carousel__veil-drops">
          {DROPS.map((d, k) => <i key={k} className="ink-drop" style={{ '--x': `${d.x}%`, '--y': `${d.y}%`, '--size': `${d.s}px`, '--d': `${d.d}ms` } as CSSProperties} />)}
        </div>
      </div>

      <button className="carousel__nav carousel__nav--prev" onClick={() => go(i - 1)} aria-label="Previous"><Icon name="left" /></button>
      <button className="carousel__nav carousel__nav--next" onClick={() => go(i + 1)} aria-label="Next"><Icon name="right" /></button>
      <div className="carousel__dots">
        {HERO_SLIDES.map((s, idx) => (
          <button key={s.id} className={idx === i ? 'is-active' : ''} onClick={() => go(idx)} aria-label={`Slide ${idx + 1}`}>
            {idx === i && <span key={i} className={`dot-fill${paused ? ' is-paused' : ''}`} />}
          </button>
        ))}
      </div>
      {/* Compteur « 01 / 03 » et repère de défilement (design éditorial) */}
      <div className="carousel__count" aria-hidden="true">{String(i + 1).padStart(2, '0')}<small> / {String(n).padStart(2, '0')}</small></div>
      <div className="carousel__cue" aria-hidden="true"><span /></div>
    </section>
  )
}
