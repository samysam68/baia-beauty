/** Logo BAÏA BEAUTY (fichiers dans /public/brand). tone « auto » : bleu nuit en mode clair, ivoire en mode sombre. */
export default function Logo({ tone = 'auto', tagline = false, height = 44 }: { tone?: 'auto' | 'marine' | 'ivoire'; tagline?: boolean; height?: number }) {
  const ar = tagline ? '-ar' : ''
  const img = (v: 'marine' | 'ivoire') => (
    <img className={`logo__img logo__img--${v}`} src={`/brand/logo-${v}${ar}.png`} alt="BAÏA BEAUTY" style={{ height }} />
  )
  if (tone === 'auto') return <>{img('marine')}{img('ivoire')}</>
  return img(tone)
}
