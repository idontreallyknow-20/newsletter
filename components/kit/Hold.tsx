'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { slow } from './motion'

/**
 * For things that cannot be taken back. Press and hold until the bar fills;
 * letting go early drains it. Enter and Space hold too. A switch device or
 * voice control that can only "click" gets a second, plain confirm step.
 */
export default function Hold({ children, holding = 'Keep holding', onConfirm, ms = 1100, disabled, className = '', again = 'Press once more to confirm' }: {
  children: ReactNode; holding?: ReactNode; onConfirm: () => void; ms?: number; disabled?: boolean; className?: string; again?: string
}) {
  const [on, setOn] = useState(false), [asked, setAsked] = useState(false)
  const bar = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null)
  const run = useRef<Animation | null>(null), pressed = useRef(0), done = useRef(false)

  useEffect(() => () => run.current?.cancel(), [])
  useEffect(() => { if (!asked) return; const t = setTimeout(() => setAsked(false), 4000); return () => clearTimeout(t) }, [asked])

  function down() {
    if (disabled || on) return
    done.current = false; pressed.current = performance.now(); setOn(true); setAsked(false)
    const a = run.current?.playState === 'running' || run.current?.playState === 'paused' ? run.current : bar.current?.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: ms * slow(bar.current), fill: 'forwards', easing: 'linear' })
    if (!a) return
    run.current = a; a.playbackRate = 1; a.play()
    a.onfinish = () => {
      if (a.playbackRate < 0) { a.cancel(); return }
      done.current = true; setOn(false); navigator.vibrate?.(12); a.cancel(); onConfirm()
    }
  }
  function up() {
    if (!on) return
    setOn(false)
    if (!done.current && run.current) { run.current.playbackRate = -2.5; run.current.play() }
  }

  return (
    <button ref={button} type="button" className={`btn k-hold ${className}`} disabled={disabled} data-on={on || undefined}
      onPointerDown={e => { if (e.button === 0) { e.currentTarget.setPointerCapture?.(e.pointerId); down() } }}
      onPointerUp={up} onPointerCancel={up} onBlur={up} onContextMenu={e => on && e.preventDefault()}
      onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down() } if (e.key === 'Escape') up() }}
      onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up() } }}
      onClick={e => {
        // A click with no press before it comes from assistive tech.
        if (disabled || e.detail !== 0 || performance.now() - pressed.current < 5000) return
        if (asked) { setAsked(false); onConfirm() } else setAsked(true)
      }}>
      <span ref={bar} className="k-hold-bar" aria-hidden="true" />
      <span className="k-hold-text" aria-live="polite">{asked ? again : on ? holding : children}</span>
    </button>
  )
}
