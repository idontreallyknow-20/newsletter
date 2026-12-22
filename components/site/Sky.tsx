import type { ReactNode } from 'react'
import { preload } from 'react-dom'
import { moonAt } from '@/lib/moon'
import { sunriseMinutes } from '@/lib/sun'
import type { Cover } from '@/lib/covers'
import Art from './art/Art'

/** `sun`: minutes the sun had been up at 7:00. `at`: how high the moon stood at 4:00, 7:00 and 9:00, in degrees. */
export interface SkyFacts { sun: number; moon: { lit: number; waxing: boolean; at: [number, number, number] } | null }

/** The real sky over Toronto on one date. */
export function skyOn(date: string): SkyFacts {
  const m = moonAt(date), at = [240, 420, 540].map(t => Math.round(moonAt(date, t).altitude * 10) / 10) as [number, number, number]
  return { sun: 420 - sunriseMinutes(date), moon: m.lit > 0.02 && Math.max(...at) > 2 ? { lit: m.lit, waxing: m.waxing, at } : null }
}

/** Four streets, so a row of dark mornings is not the same drawing four times. 100 wide, 34 tall. */
const STREETS = [
  'M0 34V17l9-9 9 9v3h5V11h14v9h4V9l3-2V2h4v2l6-4 10 9v11h6V13h18v7h4l8-8 8 8v14z',
  'M0 34V14h13v6h3l10-10 4 4V8h4v10l2 2h6V6h20v14h5l9-11 9 11h3V12h12v22z',
  'M0 34V20h6l10-12 10 12h4V10h16v10h5V15h9v5h3l11-14 3 4V5h4v10l4 5h3V13h12v21z',
  'M0 34V11h15v9h5l8-9 8 9h6V4l2-2h12l2 2v16h6V13h11v7h4l10-11 11 11v14z',
]
const WINDOWS = [[[46, 14], [53, 14], [46, 21], [81, 24]], [[44, 11], [52, 11], [52, 19], [4, 22]], [[34, 15], [40, 15], [75, 17]], [[45, 8], [51, 8], [45, 16], [5, 17]]]
/** The scene is wide enough for wires. */
const POLE = 'M0 34V-5h1.1V34zM-4-2.6h9v.7h-9zM-3 .8h7v.6h-7z'

/** The lit part of the moon: half a circle, plus or minus half an ellipse. */
function Moon({ lit, waxing }: { lit: number; waxing: boolean }) {
  const k = 1 - 2 * lit // 1 new, 0 half, -1 full
  return <svg viewBox="-10 -10 20 20"><path d={`M0-10A10 10 0 0 1 0 10A${Math.abs(k * 10).toFixed(2)} 10 0 0 ${k > 0 ? 0 : 1} 0-10z`} transform={waxing ? undefined : 'scale(-1 1)'} fill="#ffe9b8" /></svg>
}

function House({ n, day, all }: { n: number; day: number; all?: boolean }) {
  return <><path d={STREETS[n]} fill="#101a38" stroke="#101a38" strokeWidth=".6" />{WINDOWS[n].filter((_, i) => all || (day >> i) % 2 === 0).map(([x, y]) => <path className="sky-lamp" key={`${x}${y}`} d={`M${x} ${y}h4v5h-4z`} fill="#ffcf70" />)}</>
}

/**
 * The sky as it was at 7:00 that morning: how far the sun stood above or below
 * the horizon, and the moon if it was up. December is dark with the sun under
 * the roofs, June is broad daylight. `--t` on anything above it moves the clock.
 * `cover` stands over the roofs, between the sun and the street.
 */
export default function Sky({ sky, date, cover, wide, className = '', children }: { sky: SkyFacts; date: string; cover?: Cover | null; wide?: boolean; className?: string; children?: ReactNode }) {
  // The first thing on an issue and on the archive, and 2 KB.
  preload('/sky/strip.webp', { as: 'image', fetchPriority: 'high' })
  const day = Number(date.slice(8)), street = (day * 7 + Number(date.slice(5, 7))) % 4, m = sky.moon
  return (
    <span className={`sky ${wide ? 'sky--wide ' : ''}${cover ? 'sky--art ' : ''}${className}`} data-day={sky.sun > 12 || undefined} aria-hidden="true" style={{ ['--sun-up' as string]: sky.sun }}>
      <span className="sky-glow" />
      <i />
      {m && <span className="sky-moon" style={{ ['--m4' as string]: m.at[0], ['--m7' as string]: m.at[1], ['--m9' as string]: m.at[2] }}><Moon lit={m.lit} waxing={m.waxing} /></span>}
      {cover && <Art cover={cover} first={wide} />}
      {children}
      {wide
        ? <svg className="sky-street" viewBox="0 -8 400 42" preserveAspectRatio="xMidYMax slice">{[0, 1, 2, 3].map(i => <g key={i} transform={`translate(${i * 100} 0)`}><House n={(street + i) % 4} day={day} all={i % 2 === 0} /></g>)}{[62, 186, 338].map(x => <path key={x} d={POLE} transform={`translate(${x} 0)`} fill="#101a38" />)}<path d="M-60 .5Q0 7 58-2.4M66-2.4Q124 7 182-2.4M190-2.4Q262 8 334-2.4M342-2.4Q400 7 460 0M66 1Q124 10 182 1M190 1Q262 11 334 1" fill="none" stroke="#101a38" strokeWidth=".45" /></svg>
        : <svg className="sky-street" viewBox={cover ? '0 0 240 34' : '0 0 100 34'} preserveAspectRatio="none"><House n={street} day={day} />{cover && [1, 2].map(i => <g key={i} transform={`translate(${i * 100})`}><House n={(street + i) % 4} day={day + i} /></g>)}</svg>}
    </span>
  )
}

/** GPT-4-level stays in one piece: a hyphen beside a figure is no place to end a line. */
export const whole = (s: string) => s.replace(/\d-(?=\S)|(?<=\S)-(?=\d)/g, '$&\u2060')

/** A figure set as large as its box allows: "US$35" over "billion". `label` says what it counts, in the issue's own words. */
export function Big({ figure, label, className = '' }: { figure: string; label?: string | null; className?: string }) {
  const lines = figure.split(/ (?=million|billion|trillion)|(?<=\bto) |(?<=到)|(?<=\d)(?=[万亿]+(?:美元|加元|元))/)
  const unit = (l: string, i: number) => i > 0 && /^[mbt万亿]/.test(l)
  const han = (l: string) => l.replace(/[\u4e00-\u9fff]/g, 'xx').length
  const wide = Math.max(3, ...lines.map((l, i) => (unit(l, i) ? (/^[万亿]/.test(l) ? han(l) * 0.62 : 0) : han(l))))
  const n = <b className={`big-n ${label ? '' : className}`} style={label ? undefined : { ['--n' as string]: wide }}>{lines.map((l, i) => <span key={l} data-unit={unit(l, i) ? '' : undefined}>{unit(l, i) ? l : l.split(/([\u4e00-\u9fff]+)/).map((p, k) => (k % 2 ? <i key={k}>{p}</i> : p))}</span>)}</b>
  return label ? <span className={`big ${className}`} data-lines={lines.length} style={{ ['--n' as string]: wide }}>{n}<small><span>{whole(label)}</span></small></span> : n
}
