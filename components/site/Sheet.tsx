import { COPY, dateText, type Lang } from '@/lib/copy'
import Tilt from '../kit/Tilt'
import type { Entry } from './Archive'

/** Four streets, so a row of dark mornings is not the same drawing four times. 100 wide, 34 tall. */
const STREETS = [
  'M0 34V17l9-9 9 9v3h5V11h14v9h4V9l3-2V2h4v2l6-4 10 9v11h6V13h18v7h4l8-8 8 8v14z',
  'M0 34V14h13v6h3l10-10 4 4V8h4v10l2 2h6V6h20v14h5l9-11 9 11h3V12h12v22z',
  'M0 34V20h6l10-12 10 12h4V10h16v10h5V15h9v5h3l11-14 3 4V5h4v10l4 5h3V13h12v21z',
  'M0 34V11h15v9h5l8-9 8 9h6V4l2-2h12l2 2v16h6V13h11v7h4l10-11 11 11v14z',
]
const WINDOWS = [[[46, 14], [53, 14], [46, 21], [81, 24]], [[44, 11], [52, 11], [52, 19], [4, 22]], [[34, 15], [40, 15], [75, 17]], [[45, 8], [51, 8], [45, 16], [5, 17]]]

/** The lit part of the moon: half a circle, plus or minus half an ellipse. */
function Moon({ lit, waxing }: { lit: number; waxing: boolean }) {
  const k = 1 - 2 * lit // 1 new, 0 half, -1 full
  return <svg className="sheet-moon" viewBox="-10 -10 20 20"><path d={`M0-10A10 10 0 0 1 0 10A${Math.abs(k * 10).toFixed(2)} 10 0 0 ${k > 0 ? 0 : 1} 0-10z`} transform={waxing ? undefined : 'scale(-1 1)'} fill="#ffe9b8" /></svg>
}

/**
 * One issue as a small front page. The sky is the real one: how far the sun was
 * above or below the horizon in Toronto at 7:00 on that date, and the moon if it
 * was up. December is dark with the sun under the roofs, June is broad daylight.
 */
export default function Sheet({ entry: e, lang }: { entry: Entry; lang: Lang }) {
  const up = Math.max(-1, Math.min(1, e.sun / 85)) // -1 deep night, 0 sunrise at 7:00, 1 full day
  const night = up <= 0.15, day = Number(e.date.slice(8)), street = (day * 7 + Number(e.date.slice(5, 7))) % 4
  const lines = e.figure?.split(/ (?=million|billion|trillion)|(?<=\bto) |(?<=到)/) ?? []
  const wide = Math.max(3, ...lines.map((l, i) => (i && /^[mbt]/.test(l) ? 0 : l.replace(/[\u4e00-\u9fff]/g, 'xx').length)))
  return (
    <Tilt max={6}>
      <a className="sheet-card" href={e.href} lang={e.lang} data-sky={night ? 'night' : 'day'} style={{ ['--up' as string]: up.toFixed(3), ['--n' as string]: wide }}>
        <span className="sheet-sky" aria-hidden="true">
          <i />
          {night && e.moon && <span className="sheet-moon-at" style={{ ['--alt' as string]: (e.moon.altitude / 60).toFixed(3) }}><Moon lit={e.moon.lit} waxing={e.moon.waxing} /></span>}
          <b>{lines.map((l, i) => <span key={l} data-unit={i > 0 && /^[mbt]/.test(l) ? '' : undefined}>{l}</span>)}</b>
          <svg className="sheet-street" viewBox="0 0 100 34" preserveAspectRatio="none"><path d={STREETS[street]} fill="#101a38" />{night && WINDOWS[street].filter((_, i) => (day >> i) % 2 === 0).map(([x, y]) => <path key={`${x}${y}`} d={`M${x} ${y}h4v5h-4z`} fill="#ffcf70" />)}</svg>
        </span>
        <span className="sheet-ground">
          <span className="sheet-when"><time dateTime={e.date}>{dateText(e.date, lang, { month: 'short', day: 'numeric' })}</time>{e.kind === 'long' && <span>{COPY[lang].issue.long}</span>}</span>
          <strong>{e.title}</strong>
        </span>
      </a>
    </Tilt>
  )
}
