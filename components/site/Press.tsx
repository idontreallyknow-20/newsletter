'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { still } from '../kit/motion'

/**
 * The lead goes through the press once. Its headline and first paragraph wait as
 * faint dots, in the size and place they will keep, and a bar inks them as you
 * scroll. It starts low, runs ahead of you, leaves the screen and never returns.
 * Without this script the page is simply printed.
 */
export default function Press({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current!, lines = [...el.querySelectorAll<HTMLElement>('.ink')].filter(l => getComputedStyle(l).getPropertyValue('--press') !== 'off')
    // Someone who arrives in the middle of the page came to read it.
    if (still(el) || !lines.length || lines[0].getBoundingClientRect().top < window.innerHeight * 0.4) return
    let bar = 0, frame = 0

    const paint = () => {
      frame = 0
      const R = window.innerHeight, box = el.getBoundingClientRect(), top = lines[0].getBoundingClientRect().top - box.top
      const end = lines.at(-1)!.getBoundingClientRect().bottom - box.top
      // How far the first line has come up past the low mark, and the bar's place on the page.
      const run = R * 0.74 - (box.top + top)
      bar = Math.max(bar, top + run + Math.max(0, run) * 0.5)
      if (bar > end + 40) { finish(); return }
      el.style.setProperty('--bar', `${bar.toFixed(1)}px`)
      for (const l of lines) l.style.setProperty('--done', `${Math.max(0, bar - (l.getBoundingClientRect().top - box.top)).toFixed(1)}px`)
    }
    const ask = () => { if (!frame) frame = requestAnimationFrame(paint) }
    const finish = () => { delete el.dataset.press; clean() }
    const clean = () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); el.removeEventListener('focusin', finish); window.removeEventListener('beforeprint', finish) }

    el.dataset.press = ''
    paint()
    window.addEventListener('scroll', ask, { passive: true }); window.addEventListener('resize', ask); el.addEventListener('focusin', finish); window.addEventListener('beforeprint', finish)
    return () => { clean(); delete el.dataset.press }
  }, [])
  return <section ref={ref} className="front" id={id} aria-label={label}>{children}</section>
}
