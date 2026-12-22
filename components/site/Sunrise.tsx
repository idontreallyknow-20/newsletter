'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import type { Sky } from './halftone'

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ramp = (v: number, a: number, b: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export interface Moment { at: number; text: string }

function clockParts(m: number) { const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(Math.floor(m) % 60).padStart(2, '0')}` }

/**
 * The top of the front page. It is a finished page without this file: this only
 * takes the picture away, prints a live one, and ties the clock to the scroll.
 */
export default function Sunrise({ moments, sunrise, children }: { moments: Moment[]; sunrise: number; children: ReactNode }) {
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = root.current!
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduce.matches || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) { el.dataset.still = ''; return }
    let stop = () => {}, gone = false

    import('./halftone').then(({ printSky }) => {
      if (gone) return
      const canvas = el.querySelector('canvas')!
      const forced = new URLSearchParams(window.location.search).get('sky') === 'on' // for testing on a machine without a graphics card
      const sky = printSky(canvas, forced)
      if (!sky) { el.dataset.still = ''; return }
      el.dataset.live = ''
      const find = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!
      const stage = find('.sun-stage'), dot = find('.mark-day .dot'), ground = find('.sun-ground'), words = find('.sun-words'), clock = find('.sun-clock b'), half = find('.sun-clock i'), says = find('.sun-says')
      const caption = says.textContent // what the still picture shows
      const flips = [...el.querySelectorAll<HTMLElement>('[data-flip]')]
      const nav = document.querySelector<HTMLElement>('.head')
      let W = 0, H = 0, R = 0, G = 0, low = 0, girth = 0, span = 1, dx = 0, dy = 0, dr = 0, tops: number[] = []
      let want = 0, p = -1, frame = 0, spoke = -1
      let intro = performance.now(), lens = 0, lensTo = 0, px = 0, py = 0
      const first = moments[0].at, last = Math.max(sunrise + 8, 7 * 60 + 4)

      const measure = () => {
        const s = stage.getBoundingClientRect(), d = dot.getBoundingClientRect()
        const g = ground.offsetHeight, end = words.getBoundingClientRect().bottom, free = s.bottom - end - g
        // The words don't fit on one screen: this reader gets the finished page, which grows with them.
        if (free < 24) return false
        // Where the form sits under the headline, the sun waits below it, over lower roofs.
        const stacked = s.width < 641, r = Math.max(48, stacked ? free * 0.6 : free - 12)
        low = stacked ? (end - s.top + free * 0.45) / s.height : 0
        girth = Math.min(s.width * 0.2, free * 0.42)
        const fresh = Math.abs(s.width - W) > 1 || Math.abs(s.height - H) > 1 || Math.abs(r - R) > 8 || Math.abs(g - G) > 4
        W = s.width; H = s.height; R = r; G = g
        span = Math.max(1, el.offsetHeight - H)
        dx = d.left + d.width / 2 - s.left; dy = d.top + d.height / 2 - s.top; dr = d.width / 2
        tops = flips.map(f => { const r = f.getBoundingClientRect(); return (r.top + r.height / 2 - s.top) / H })
        if (fresh) sky.size(W, H, R, G)
        return true
      }

      const draw = (now: number) => {
        // Night until a third of the way down, then the sun, then the paper.
        const minutes = p < 0.42 ? mix(first, sunrise - 7, p / 0.42) : mix(sunrise - 7, last, (p - 0.42) / 0.58)
        const light = mix(-0.42, 1.62, ramp(p, 0.22, 0.98) * 0.55 + clamp((p - 0.22) / 0.76) * 0.45)
        const up = ramp(p, 0.36, 0.7), dock = ramp(p, 0.72, 0.95)
        const big = low ? girth : Math.min(H * 0.105, W * 0.1)
        const s: Sky = {
          light, soft: 0.24, lit: mix(0.04, 1, clamp(p / 0.62)), glow: ramp(p, 0.2, 0.42) * (1 - ramp(p, 0.72, 0.94)),
          sun: [mix(W * (low ? 0.3 : 0.525), dx, dock), mix(mix(H * 1.05, H * (low || 0.56), up), dy, dock), mix(big, dr, dock)],
          fade: 1, lens, pointer: [px, py], cell: 6.5,
        }
        const born = clamp((now - intro) / 900)
        if (born < 1) { const e = 1 - (1 - born) ** 4; s.cell = mix(34, 6.5, e); s.fade = mix(0.8, 1, e) }
        sky.draw(s)

        const line = clamp(1 - light, 0, 1) // where ink turns to paper, from the top
        stage.style.setProperty('--line', `${(line * 100).toFixed(2)}%`)
        flips.forEach((f, i) => { const day = tops[i] > line; if ((f.dataset.flip === 'day') !== day) f.dataset.flip = day ? 'day' : 'night' })
        if (nav) { const d = line < 0.04 ? 'day' : 'night'; if (nav.dataset.sky !== d) nav.dataset.sky = d }
        stage.dataset.sun = p > 0.945 ? 'docked' : 'free'
        const t = clockParts(minutes)
        if (clock.textContent !== t) { clock.textContent = t; half.textContent = minutes < 720 ? 'AM' : 'PM' }
        let k = 0
        for (let i = 0; i < moments.length; i++) if (minutes >= moments[i].at) k = i
        if (k !== spoke) {
          says.textContent = moments[k].text
          if (spoke >= 0) says.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' })
          spoke = k
        }
        return born < 1
      }

      let before = 0, slowFrames = 0
      const tick = (now: number) => {
        frame = 0
        // Eight long frames in a row: print fewer pixels, or go back to the still if the reader hasn't moved yet.
        const took = now - before
        before = now
        slowFrames = !forced && took > 40 && took < 1000 ? slowFrames + 1 : 0
        if (slowFrames >= 8) {
          slowFrames = 0
          if (sky.ease()) { sky.size(W, H, R, G) } else if (p < 0.02) { stop(); return }
        }
        const gap = want - p, lgap = lensTo - lens
        p = Math.abs(gap) < 0.0004 ? want : p + gap * 0.16
        lens = Math.abs(lgap) < 0.004 ? lensTo : lens + lgap * 0.18
        const busy = draw(now)
        if (busy || p !== want || lens !== lensTo) ask()
      }
      const ask = () => { if (!frame && !document.hidden) frame = requestAnimationFrame(tick) }
      const scroll = () => {
        const y = -el.getBoundingClientRect().top
        want = clamp(y / span)
        if (y < el.offsetHeight + 50) ask()
      }
      const resize = () => { if (!measure()) { stop(); return } scroll(); ask() }
      const move = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return
        const r = stage.getBoundingClientRect()
        px = e.clientX - r.left; py = e.clientY - r.top
        const over = (e.target as Element).closest('a,button,input,form,label')
        lensTo = over || py > H ? 0 : 1; ask()
      }
      const out = () => { lensTo = 0; ask() }
      const lost = (e: Event) => { e.preventDefault(); delete el.dataset.live; el.dataset.still = ''; stopAll() }

      if (!measure()) { delete el.dataset.live; el.dataset.still = ''; return }
      want = clamp(-el.getBoundingClientRect().top / span); p = want
      if (p > 0.02) intro = -1e9
      tick(performance.now())
      const seen = new ResizeObserver(resize); seen.observe(stage)
      document.fonts?.ready.then(() => !gone && resize())
      window.addEventListener('scroll', scroll, { passive: true })
      document.addEventListener('visibilitychange', ask)
      stage.addEventListener('pointermove', move); stage.addEventListener('pointerleave', out)
      canvas.addEventListener('webglcontextlost', lost)
      const stopAll = () => {
        cancelAnimationFrame(frame); seen.disconnect()
        window.removeEventListener('scroll', scroll); document.removeEventListener('visibilitychange', ask)
        stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerleave', out)
        stage.style.removeProperty('--line'); delete stage.dataset.sun
        says.textContent = caption; flips.forEach(f => { f.dataset.flip = 'night' })
        if (nav) delete nav.dataset.sky
      }
      stop = () => { canvas.removeEventListener('webglcontextlost', lost); stopAll(); delete el.dataset.live; el.dataset.still = '' }
    }).catch(() => { el.dataset.still = '' })

    const change = () => { if (reduce.matches) stop() }
    reduce.addEventListener('change', change)
    return () => { gone = true; reduce.removeEventListener('change', change); stop() }
  }, [moments, sunrise])

  return <section ref={root} className="sun" aria-label="Daily Brief">{children}</section>
}
