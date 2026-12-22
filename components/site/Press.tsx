'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { still } from '../kit/motion'

/**
 * A press bar rides down the page as you scroll. Above it the page is printed.
 * Below it lies what went in: the draft, as typed, in loose strips. Without this
 * script the page is simply printed.
 */
export default function Press({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current!, sheet = el.firstElementChild as HTMLElement
    if (still(el)) return
    const cells = [...sheet.querySelectorAll<HTMLElement>('.cell')]
    const raws = [...sheet.querySelectorAll<HTMLElement>('.raw')]
    let bar = 0, frame = 0, done = false, tops: number[] = [], rawTops: number[] = [], H = 1, reach = 1

    const measure = () => {
      const s = sheet.getBoundingClientRect()
      H = sheet.offsetHeight; reach = window.innerHeight
      tops = cells.map(c => c.getBoundingClientRect().top - s.top)
      rawTops = raws.map(r => (r.parentElement as HTMLElement).getBoundingClientRect().top - s.top)
    }
    const paint = () => {
      frame = 0
      // The bar sits low on the screen and only ever moves down: print does not come off.
      const top = sheet.getBoundingClientRect().top
      const y = reach * 0.74 - top
      const tail = reach * 0.98 - top // as the sheet runs out, the bar runs ahead to meet its end
      const target = y + Math.max(0, Math.min(1, (y - H * 0.72) / (H * 0.2))) * (tail - y)
      bar = Math.max(bar, target)
      if (bar >= H) { finish(); return }
      sheet.style.setProperty('--bar', `${bar.toFixed(1)}px`)
      cells.forEach((c, i) => c.style.setProperty('--at', `${(bar - tops[i]).toFixed(1)}px`))
      raws.forEach((r, i) => {
        const near = Math.max(0, Math.min(1, (rawTops[i] - bar) / (reach * 0.3) + 0.3))
        r.style.setProperty('--loose', near.toFixed(3))
        r.style.setProperty('--cut', `${(bar - rawTops[i] - 6).toFixed(1)}px`)
      })
    }
    const ask = () => { if (!frame && !done) frame = requestAnimationFrame(paint) }
    const finish = () => { done = true; delete el.dataset.press; clean() }
    const resize = () => { measure(); ask() }
    // Tab or find-in-page can land below the bar. Print the page at once.
    const focus = (e: FocusEvent) => { const r = (e.target as Element).getBoundingClientRect(); if (r.bottom - sheet.getBoundingClientRect().top > bar) finish() }
    const seen = new ResizeObserver(resize)
    const clean = () => { cancelAnimationFrame(frame); seen.disconnect(); window.removeEventListener('scroll', ask); sheet.removeEventListener('focusin', focus); window.removeEventListener('beforeprint', finish) }

    // Someone who arrives in the middle of the page came to read it.
    if (sheet.getBoundingClientRect().top < window.innerHeight * 0.3) return
    el.dataset.press = ''
    measure(); paint(); seen.observe(sheet)
    window.addEventListener('scroll', ask, { passive: true }); sheet.addEventListener('focusin', focus); window.addEventListener('beforeprint', finish)
    return () => { clean(); delete el.dataset.press }
  }, [])
  return <section ref={ref} className="front" id={id} aria-label={label}>{children}</section>
}
