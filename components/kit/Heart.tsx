'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { slow, still } from './motion'

const SHAPE = 'M16 28.4 4.6 17.2C1 13.6 1.2 8 5 5.2 8.7 2.5 13.4 3.6 16 7.4 18.6 3.6 23.3 2.5 27 5.2 30.8 8 31 13.6 27.4 17.2Z'

/** Fills with ink from the bottom, with a wave on top that settles. Pressing again drains it. */
export default function Heart({ on, onChange, label, onLabel }: { on: boolean; onChange: (on: boolean) => void; label: string; onLabel: string }) {
  const clip = useId(), wave = useRef<SVGPathElement>(null), level = useRef(on ? 1 : 0), frame = useRef(0)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const el = wave.current
    if (!el) return
    const draw = (l: number, swing: number, phase: number) => {
      const y = 30 - l * 30
      let d = `M-2 34 L-2 ${y.toFixed(2)}`
      for (let x = -2; x <= 34; x += 3) d += ` L${x} ${(y + Math.sin(x * 0.32 + phase) * swing).toFixed(2)}`
      el.setAttribute('d', `${d} L34 34Z`)
    }
    const goal = on ? 1.06 : 0
    cancelAnimationFrame(frame.current)
    if (still(el) || !ready) { level.current = goal; draw(goal, 0, 0); setReady(true); return }
    const from = level.current, start = performance.now(), ms = (on ? 780 : 420) * slow(el)
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms), e = 1 - (1 - t) ** 3
      level.current = from + (goal - from) * e
      draw(level.current, 2.6 * Math.sin(Math.PI * Math.min(1, t * 1.05)), now / (90 * slow(el)))
      if (t < 1) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on])

  return (
    <button type="button" className="btn btn--line k-heart" aria-pressed={on} onClick={() => onChange(!on)}>
      <svg viewBox="0 0 32 32" width="20" height="20" aria-hidden="true">
        <clipPath id={clip}><path d={SHAPE} /></clipPath>
        <g clipPath={`url(#${clip})`}><path ref={wave} d={on ? 'M-2 34L-2-2L34-2L34 34Z' : ''} fill="var(--sun)" /></g>
        <path d={SHAPE} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
      <span className="k-heart-text"><span data-show={!on || undefined}>{label}</span><span data-show={on || undefined} aria-hidden="true">{onLabel}</span></span>
    </button>
  )
}
