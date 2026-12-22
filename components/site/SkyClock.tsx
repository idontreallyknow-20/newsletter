'use client'

import { useState } from 'react'
import { SKY, type Lang } from '@/lib/copy'

const said = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`

/** Moves the clock over every sheet at once. The sheets do the rest in CSS, each from its own sunrise. */
export default function SkyClock({ lang }: { lang: Lang }) {
  const t = SKY[lang], [at, setAt] = useState(420)
  const label = lang === 'zh' ? `早上${said(at)}` : `${said(at)} AM`
  return (
    <div className="clock">
      <output className="clock-at" htmlFor="clock">{said(at)}<small>{lang === 'zh' ? '' : ' AM'}</small></output>
      <div className="clock-run" style={{ ['--p' as string]: (at - 240) / 300 }}>
        <span aria-hidden="true"><i /></span>
        <input id="clock" type="range" min={240} max={540} step={5} value={at} aria-label={t.time} aria-valuetext={label} aria-describedby="clock-help"
          onChange={e => {
            const v = Number(e.target.value)
            setAt(v)
            e.target.closest<HTMLElement>('main')?.style.setProperty('--t', String(v - 420))
          }} />
        <ol aria-hidden="true">{[4, 5, 6, 7, 8, 9].map(h => <li key={h}>{h}</li>)}</ol>
      </div>
      <p id="clock-help">{t.timeHelp}</p>
      <noscript><style>{'.clock{display:none}'}</style></noscript>
    </div>
  )
}
