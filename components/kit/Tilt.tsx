'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { slow, spring, still } from './motion'

/** Swings with the speed of the pointer, like a sheet of paper held by one edge, then settles. */
export default function Tilt({ children, max = 9, className = '' }: { children: ReactNode; max?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const inner = el.firstElementChild as HTMLElement
    const s = spring(2, ([y, z]) => { inner.style.transform = y || z ? `perspective(900px) rotateY(${y.toFixed(2)}deg) rotate(${z.toFixed(2)}deg)` : '' }, { stiffness: 130, damping: 9 })
    let last = 0, at = 0, idle: ReturnType<typeof setTimeout>
    const cap = (v: number) => Math.max(-max, Math.min(max, v))
    const move = (e: PointerEvent) => {
      if (still(el)) return
      const dt = Math.max(8, e.timeStamp - at)
      if (at && dt < 100) {
        const v = (e.clientX - last) / dt // pixels a millisecond
        s.to([cap(v * 9), cap(v * 3)], slow(el))
      }
      last = e.clientX; at = e.timeStamp
      clearTimeout(idle); idle = setTimeout(() => s.to([0, 0], slow(el)), 60)
    }
    const leave = () => { at = 0; clearTimeout(idle); s.to([0, 0], slow(el)) }
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave)
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); clearTimeout(idle); s.stop() }
  }, [max])
  return <div ref={ref} className={`k-tilt ${className}`}>{children}</div>
}
