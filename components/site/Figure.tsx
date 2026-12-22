import type { ReactNode } from 'react'
import type { Figure as FigureSpec } from '@/lib/articles'
import Phrases from './Phrases'

const INK = 'var(--ink)', RED = 'var(--sun)', SAID = 'var(--sun-text)', RULE = 'var(--rule)', MUTED = 'var(--muted)'

/** `digits`: as many decimals as the chart's own numbers have. */
function fmt(v: number, unit?: string, digits = 1) {
  if (unit === 'USD') return v < 1 ? `${Math.round(v * 100)}¢` : `$${v}`
  if (unit === 'CAD k') return v >= 1000 ? `$${Number((v / 1000).toFixed(2))}M` : `$${v}K`
  const s = Math.abs(v) >= 1000 ? v.toLocaleString('en-CA') : String(Number(v.toFixed(digits)))
  return unit === '%' ? `${s}%` : unit ? `${s} ${unit}` : s
}

/** About four round numbers up to `max`: 5, 10, 15, 20 and never 297.5. */
function ticks(max: number) {
  const raw = max / 4, ten = 10 ** Math.floor(Math.log10(raw)), off = (n: number) => Math.abs(Math.log((n * ten) / raw))
  const by = [1, 2, 2.5, 5, 10].reduce((a, b) => (off(b) < off(a) ? b : a)) * ten
  return Array.from({ length: Math.floor(max / by + 1e-6) }, (_, i) => by * (i + 1))
}

/** One drawing of the numbers. A phone gets its own, so its labels are full size and not a wide chart's shrunk. */
function Plot({ figure, id, phone }: { figure: FigureSpec; id: string; phone?: boolean }) {
  const { kind, data, unit } = figure, last = data.length - 1
  const digits = Math.max(1, ...data.map(d => String(d.value).split('.')[1]?.length ?? 0)), say = (v: number) => fmt(v, unit, digits)
  const max = Math.max(...data.map(d => d.value), 0), min = Math.min(...data.map(d => d.value), 0), lines = ticks(max)
  const W = phone ? 350 : 640, H = phone ? 250 : 320, padT = 34, padB = 30, type = { fontSize: phone ? 16 : 17, fontFamily: 'var(--small)' }
  const padL = 12 + Math.round(Math.max(...lines.map(v => say(v).length)) * type.fontSize * 0.7)
  const y = (v: number) => padT + (1 - (v - min) / (max - min || 1)) * (H - padT - padB), zero = y(0)
  const print = (body: ReactNode) => (
    <svg className={phone ? 'figure-small' : 'figure-wide'} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={id}>
      <title id={id}>{figure.title}</title>
      {lines.map(v => <g key={v}><line x1={padL} x2={W} y1={y(v)} y2={y(v)} stroke={RULE} strokeWidth="1" /><text {...type} x={padL - 8} y={y(v) + 5} fill={MUTED} textAnchor="end">{say(v)}</text></g>)}
      {body}
    </svg>
  )

  if (kind === 'bars') {
    const gap = 10, bw = (W - padL - gap * last) / data.length
    return print(<>
      <line x1={padL} x2={W} y1={zero} y2={zero} stroke={INK} strokeWidth="1.5" />
      {data.map((d, i) => {
        const x = padL + i * (bw + gap), top = Math.min(y(d.value), zero)
        return (
          <g key={d.label}>
            <rect x={x} y={top} width={bw} height={Math.max(1, Math.abs(y(d.value) - zero))} fill={i === last ? RED : INK} />
            <text {...type} x={x + bw / 2} y={H - 8} fill={MUTED} textAnchor="middle">{d.label}</text>
            <text {...type} x={x + bw / 2} y={top - 7} fill={i === last ? SAID : INK} textAnchor="middle">{say(d.value)}</text>
          </g>
        )
      })}
    </>)
  }
  const pts = data.map((d, i) => [padL + 5 + (i * (W - padL - 11)) / Math.max(1, last), y(d.value)] as const), [endX, endY] = pts[last]
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' '), falls = last > 0 && data[last].value < data[last - 1].value
  return print(<>
    <path d={`${path} L${endX},${zero} L${pts[0][0]},${zero} Z`} fill={INK} opacity="0.06" />
    <path d={path} fill="none" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
    {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={i === last ? 5 : 3} fill={i === last ? RED : INK} />)}
    {/* A phone has room for every second year, counted back from the newest. */}
    {data.map((d, i) => (!phone || (last - i) % 2 === 0) && <text {...type} key={d.label} x={i === 0 ? padL : i === last ? W : pts[i][0]} y={H - 8} fill={MUTED} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}>{d.label}</text>)}
    {/* On the side of the point that the line does not come from. */}
    <text {...type} x={W} y={falls ? endY + 26 : endY - 13} fontSize="20" fill={SAID} textAnchor="end" stroke="var(--paper)" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke">{say(data[last].value)}</text>
  </>)
}

/** A chart, drawn as plain SVG in the page's own two inks. */
export default function Figure({ figure, id }: { figure: FigureSpec; id: string }) {
  const d = figure.data[0]
  return (
    <figure className={`figure${figure.kind === 'stat' ? ' figure--stat' : ''}`}>
      <div className="figure-title"><Phrases text={figure.title} lang="en" /></div>
      {figure.kind === 'stat' ? <div><div className="big">{fmt(d.value, figure.unit, 2)}</div><div className="big-label">{d.label}</div></div> : <><Plot figure={figure} id={`${id}-t`} /><Plot figure={figure} id={`${id}-s`} phone /></>}
      <figcaption className="figure-cap"><Phrases text={figure.caption} lang="en" /></figcaption>
    </figure>
  )
}
