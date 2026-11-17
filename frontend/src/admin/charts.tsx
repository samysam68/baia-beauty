import { fmtNum } from './csv'

const PALETTE = ['var(--a-pink)', 'var(--a-blue)', 'var(--a-green)', 'var(--a-amber)', 'var(--a-violet)', 'var(--a-gray)']
export const color = (i: number) => PALETTE[i % PALETTE.length]

const short = (n: number) => (n >= 1e6 ? `${fmtNum(n / 1e6, 1)} M` : n >= 1e3 ? `${fmtNum(n / 1e3, n >= 1e4 ? 0 : 1)} k` : fmtNum(n))

function niceMax(v: number) {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p
}

/** Barres (axe gauche) + courbe optionnelle (axe droit). */
export function ComboChart({ data, barName, lineName, fmtBar = short }: {
  data: { label: string; bar: number; line?: number }[]; barName: string; lineName?: string; fmtBar?: (n: number) => string
}) {
  const W = 760, H = 260, L = 56, R = lineName ? 44 : 12, T = 12, B = 28
  const maxB = niceMax(Math.max(...data.map((d) => d.bar), 1))
  const maxL = niceMax(Math.max(...data.map((d) => d.line ?? 0), 1))
  const bw = (W - L - R) / Math.max(1, data.length)
  const y = (v: number, m: number) => T + (H - T - B) * (1 - v / m)
  const step = Math.ceil(data.length / 14)
  const pts = data.map((d, i) => `${L + i * bw + bw / 2},${y(d.line ?? 0, maxL)}`).join(' ')
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${barName}${lineName ? ' et ' + lineName : ''}`}>
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <g key={g}>
            <line x1={L} x2={W - R} y1={y(maxB * g, maxB)} y2={y(maxB * g, maxB)} className="chart__grid" />
            <text x={L - 6} y={y(maxB * g, maxB) + 4} textAnchor="end" className="chart__tick">{short(maxB * g)}</text>
            {lineName && <text x={W - R + 6} y={y(maxL * g, maxL) + 4} className="chart__tick">{short(maxL * g)}</text>}
          </g>
        ))}
        {data.map((d, i) => {
          const h = (H - T - B) * (d.bar / maxB)
          return (
            <g key={i}>
              <rect x={L + i * bw + bw * 0.16} y={H - B - h} width={Math.max(1, bw * 0.68)} height={h} rx={Math.min(4, bw / 4)} fill="var(--a-pink)" opacity={lineName ? 0.85 : 1}>
                <title>{`${d.label} — ${barName} : ${fmtBar(d.bar)}${lineName ? ` · ${lineName} : ${fmtNum(d.line ?? 0)}` : ''}`}</title>
              </rect>
              {i % step === 0 && <text x={L + i * bw + bw / 2} y={H - 8} textAnchor="middle" className="chart__tick">{d.label}</text>}
            </g>
          )
        })}
        {lineName && <polyline points={pts} fill="none" stroke="var(--a-blue)" strokeWidth="2.2" strokeLinejoin="round" />}
      </svg>
      <ul className="legend"><li><i style={{ background: 'var(--a-pink)' }} />{barName}</li>{lineName && <li><i style={{ background: 'var(--a-blue)' }} />{lineName}</li>}</ul>
    </div>
  )
}

/** Courbes multiples (même axe). */
export function LineChart({ labels, series }: { labels: string[]; series: { name: string; values: number[] }[] }) {
  const W = 760, H = 240, L = 56, R = 12, T = 12, B = 28
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 1))
  const n = Math.max(1, labels.length - 1)
  const x = (i: number) => L + ((W - L - R) * i) / n
  const y = (v: number) => T + (H - T - B) * (1 - v / max)
  const step = Math.ceil(labels.length / 14)
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={series.map((s) => s.name).join(', ')}>
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <g key={g}>
            <line x1={L} x2={W - R} y1={y(max * g)} y2={y(max * g)} className="chart__grid" />
            <text x={L - 6} y={y(max * g) + 4} textAnchor="end" className="chart__tick">{short(max * g)}</text>
          </g>
        ))}
        {series.map((s, si) => (
          <g key={s.name}>
            <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={color(si + 1)} strokeWidth="2.2" strokeLinejoin="round" />
            {s.values.length <= 40 && s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="2.6" fill={color(si + 1)}><title>{`${labels[i]} — ${s.name} : ${fmtNum(v)}`}</title></circle>)}
          </g>
        ))}
        {labels.map((l, i) => (i % step === 0 ? <text key={i} x={x(i)} y={H - 8} textAnchor="middle" className="chart__tick">{l}</text> : null))}
      </svg>
      <ul className="legend">{series.map((s, i) => <li key={s.name}><i style={{ background: color(i + 1) }} />{s.name}</li>)}</ul>
    </div>
  )
}

/** Barres horizontales classées. */
export function HBars({ items, fmt = fmtNum, max }: { items: { name: string; value: number; sub?: string }[]; fmt?: (n: number) => string; max?: number }) {
  const m = max ?? Math.max(...items.map((i) => i.value), 1)
  if (!items.length) return <p className="muted">Aucune donnée sur cette période.</p>
  return (
    <ul className="hbars">
      {items.map((it, i) => (
        <li key={it.name + i}>
          <span className="hbars__name" title={it.name}>{it.name}{it.sub && <small>{it.sub}</small>}</span>
          <span className="hbars__bar"><i style={{ width: `${(it.value / m) * 100}%`, background: color(0) }} /></span>
          <b>{fmt(it.value)}</b>
        </li>
      ))}
    </ul>
  )
}

export function Donut({ items, fmt = fmtNum }: { items: { name: string; value: number }[]; fmt?: (n: number) => string }) {
  const total = items.reduce((s, i) => s + i.value, 0)
  if (!total) return <p className="muted">Aucune donnée sur cette période.</p>
  const R = 52, C = 2 * Math.PI * R
  let acc = 0
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label="Répartition">
        <g transform="rotate(-90 70 70)">
          {items.map((it, i) => {
            const len = (it.value / total) * C
            const el = <circle key={it.name} cx="70" cy="70" r={R} fill="none" stroke={color(i)} strokeWidth="22" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc}><title>{`${it.name} : ${fmt(it.value)}`}</title></circle>
            acc += len
            return el
          })}
        </g>
        <text x="70" y="68" textAnchor="middle" className="donut__total">{fmt(total)}</text>
      </svg>
      <ul className="legend legend--col">
        {items.map((it, i) => <li key={it.name}><i style={{ background: color(i) }} />{it.name}<b>{Math.round((it.value / total) * 100)} %</b></li>)}
      </ul>
    </div>
  )
}

/** Entonnoir de conversion. */
export function Funnel({ steps }: { steps: { name: string; value: number }[] }) {
  const top = Math.max(steps[0]?.value ?? 1, 1)
  return (
    <ul className="funnel">
      {steps.map((s, i) => (
        <li key={s.name}>
          <div className="funnel__bar" style={{ width: `${Math.max(4, (s.value / top) * 100)}%`, background: color(0), opacity: 1 - i * 0.14 }}>
            <span>{s.name}</span><b>{fmtNum(s.value)}</b>
          </div>
          <small>{i === 0 ? '100 %' : `${fmtNum((s.value / Math.max(1, steps[i - 1].value)) * 100, 1)} % de l'étape précédente`}</small>
        </li>
      ))}
    </ul>
  )
}
