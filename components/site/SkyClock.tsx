'use client'

import { useRef, useState } from 'react'
import { SKY, type Lang } from '@/lib/copy'

const said = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`

/** Moves the clock over every sheet at once. The sheets do the rest in CSS, each from its own sunrise. */
export default function SkyClock({ lang }: { lang: Lang }) {
  const t = SKY[lang], [at, setAt] = useState(420)
  // A finger that lands on the slider on its way down the page must not move it. Nothing changes until it goes sideways or lifts.
  const touch = useRef<{ x: number; y: number } | null>(null)
  function set(input: HTMLInputElement, v: number) {
    setAt(v)
    input.closest<HTMLElement>('main')?.style.setProperty('--t', String(v - 420))
  }
  const label = lang === 'zh' ? `早上${said(at)}` : `${said(at)} AM`
  return (
    <div className="clock">
      <output className="clock-at" htmlFor="clock">{said(at)}<small>{lang === 'zh' ? '' : ' AM'}</small></output>
      <div className="clock-run" style={{ ['--p' as string]: (at - 240) / 300 }}>
        <span aria-hidden="true"><i /></span>
        <input id="clock" type="range" min={240} max={540} step={5} value={at} aria-label={t.time} aria-valuetext={label} aria-describedby="clock-help"
          onPointerDown={e => { touch.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null }}
          onPointerMove={e => { const from = touch.current; if (from && Math.abs(e.clientX - from.x) > 6 && Math.abs(e.clientX - from.x) > Math.abs(e.clientY - from.y)) touch.current = null }}
          onPointerCancel={() => { touch.current = null }}
          onPointerUp={e => {
            if (!touch.current) return
            touch.current = null
            const box = e.currentTarget.getBoundingClientRect(), p = Math.min(1, Math.max(0, (e.clientX - box.left - 14) / (box.width - 28)))
            set(e.currentTarget, 240 + Math.round(p * 60) * 5)
          }}
          onChange={e => { if (!touch.current) set(e.target, Number(e.target.value)) }} />
        <ol aria-hidden="true">{[4, 5, 6, 7, 8, 9].map(h => <li key={h}>{h}</li>)}</ol>
      </div>
      <p id="clock-help">{t.timeHelp}</p>
      <noscript><style>{'.clock{display:none}'}</style></noscript>
    </div>
  )
}
