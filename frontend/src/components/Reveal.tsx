import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/** Fait apparaître son contenu (fondu + glissement) quand il entre dans l'écran. `delay` en ms pour un effet en cascade. */
export default function Reveal({ children, className = '', delay = 0, as: Tag = 'div' }: {
  children: ReactNode; className?: string; delay?: number; as?: 'div' | 'section' | 'li'
}) {
  const ref = useRef<HTMLElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') { setShown(true); return }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); io.disconnect() }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const T = Tag as 'div'
  return (
    <T ref={ref as never} className={`reveal${shown ? ' is-in' : ''} ${className}`.trim()} style={{ '--reveal-delay': `${delay}ms` } as CSSProperties}>
      {children}
    </T>
  )
}
