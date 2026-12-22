'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { slow, spring, still } from './motion'

/** Leans toward a mouse that comes close. The click area never moves, only the paint. */
export default function Magnetic({ children, reach = 56, pull = 0.28, className = '' }: { children: ReactNode; reach?: number; pull?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const inner = el.firstElementChild as HTMLElement
    const s = spring(2, ([x, y]) => { inner.style.translate = x || y ? `${x.toFixed(2)}px ${y.toFixed(2)}px` : '' }, { stiffness: 220, damping: 16 })
    let near = false
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
      const inside = Math.abs(dx) < r.width / 2 + reach && Math.abs(dy) < r.height / 2 + reach
      if (inside && !still(el)) { near = true; s.to([dx * pull * 0.5, dy * pull], slow(el)) }
      else if (near) { near = false; s.to([0, 0], slow(el)) }
    }
    const leave = () => { if (near) { near = false; s.to([0, 0], slow(el)) } }
    window.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerleave', leave)
    return () => { window.removeEventListener('pointermove', move); document.removeEventListener('pointerleave', leave); s.stop() }
  }, [reach, pull])
  return <span ref={ref} className={`k-magnetic ${className}`}>{children}</span>
}
