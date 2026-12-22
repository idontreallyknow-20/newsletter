'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import type { Shot, Rest } from './carrier'
import { FLIGHT, clamp, dawn, mix, ramp } from './dawn'
import type { Sky } from './halftone'


export interface Moment { at: number; text: string }

function clockParts(m: number) { const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(Math.floor(m) % 60).padStart(2, '0')}` }

/**
 * The top of the front page. It is a finished page without this file: this only
 * takes the picture away, prints a live one, and ties the clock and the street to
 * the scroll. The paper thrown at 7:00 lands under the latest headline, and opens
 * into the page below as that page comes up.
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
      const stage = find('.sun-stage'), dot = find('.mark-day .dot'), ground = find('.sun-ground'), words = find('.sun-words'), clock = find('.sun-clock b'), half = find('.sun-clock i'), says = find('.sun-says'), skip = find('.sun-skip'), cast = find<HTMLCanvasElement>('.sun-cast')
      const front = document.querySelector<HTMLElement>('.front'), page = front?.querySelector<HTMLElement>('.front-in'), folds = front?.querySelectorAll<HTMLElement>('.front-fold')
      let crew: { draw(s: Shot, dpr: number): void } | undefined, beat = 0, t = 0, top = 0, k = 1, rest: Rest = { x: 0, y: 0, w: 0, h: 0 }, crease = 0, folded = '', slid = 0
      const caption = says.textContent // what the still picture shows
      const flips = [...el.querySelectorAll<HTMLElement>('[data-flip]')]
      const nav = document.querySelector<HTMLElement>('.head')
      let W = 0, H = 0, R = 0, G = 0, low = 0, girth = 0, span = 1, dx = 0, dy = 0, dr = 0, tops: number[] = []
      let want = 0, p = -1, frame = 0, spoke = -1
      let intro = performance.now(), lens = 0, lensTo = 0, px = 0, py = 0
      const day = dawn(moments[0].at, sunrise)

      const measure = () => {
        const s = stage.getBoundingClientRect(), d = dot.getBoundingClientRect()
        const g = ground.offsetHeight, end = words.getBoundingClientRect().bottom, free = s.bottom - end - g
        // The words don't fit on one screen: this reader gets the finished page, which grows with them.
        if (free < 24 || el.offsetHeight - s.height < 200) return false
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
        k = clamp(Math.min(free - 8, H * 0.145) / 71, 0.8, 3)
        top = Math.max(0, H - G - Math.max(R * 1.15, k * 96))
        const a = { left: skip.offsetLeft + s.left, top: ground.offsetTop + skip.offsetTop + s.top, right: skip.offsetLeft + skip.offsetWidth + s.left }, pad = W < 901 ? 0 : 20, x = a.left - s.left - (W < 901 ? 10 : pad)
        rest = { x, y: a.top - s.top - 4, w: a.right - s.left + (W < 901 ? 10 : pad) - x, h: H - (a.top - s.top) + 4 }
        const m = sky.scale(), cw = Math.round(W * m), ch = Math.round((H - top) * m)
        if (cast.width !== cw || cast.height !== ch) { cast.width = cw; cast.height = ch; cast.style.top = `${top}px`; cast.style.height = `${H - top}px` }
        if (front && page) crease = page.querySelector('h2')!.getBoundingClientRect().bottom - front.getBoundingClientRect().top + 14
        return true
      }
      const perform = () => crew?.draw({ p, seven: day.seven, light: day.light(p), t, W, top, k, plan: sky.plan, rest: slid ? { ...rest, y: rest.y + slid } : rest }, sky.scale())

      // The paper in the corner is the page below, folded. It opens as it comes up.
      const unfold = () => {
        if (!front || !page || !folds) return
        const seen = window.innerHeight - front.getBoundingClientRect().top, wide = ramp(seen, 0, H * 0.42), lag = ramp(seen, H * 0.05, H * 0.5), down = ramp(seen, Math.min(crease, H * 0.6), Math.min(crease, H * 0.6) + H * 0.24)
        // The folded end is drawn down into the open sheet, so the headline is never there twice.
        const slip = ramp(seen, H * 0.06, H * 0.3) * (rest.h + 4)
        if (slip !== slid) { slid = slip; skip.style.transform = slip ? `translateY(${slip.toFixed(1)}px)` : ''; skip.style.visibility = slip > rest.h ? 'hidden' : ''; perform() }
        const open = seen <= 0 ? 'shut' : down >= 1 ? '' : `${wide.toFixed(4)} ${down.toFixed(4)}`
        if (open === folded) return
        folded = open
        if (!open) { delete front.dataset.fold; page.style.clipPath = ''; return }
        front.dataset.fold = ''
        const tall = page.offsetHeight, l = rest.x, r = rest.x + rest.w, y = crease + (Math.min(tall, H * 1.1) - crease) * down
        const a = l * (1 - wide), b = l * (1 - lag), c = mix(r, W, wide), d = mix(r, W, lag), poly = (...v: number[]) => `polygon(${v.map((n, i) => `${n.toFixed(1)}px${i % 2 && i < v.length - 1 ? ',' : ''}`).join(' ')})`
        page.style.clipPath = poly(a, -2, c, -2, d, y, b, y)
        folds[0].style.clipPath = poly(a, -2, l, -2, l, y, b, y); folds[0].style.opacity = String(1 - lag)
        folds[1].style.clipPath = poly(b, crease, d, crease, d, y, b, y); folds[1].style.opacity = String(1 - down)
      }

      const draw = (now: number) => {
        const minutes = day.minutes(p), light = day.light(p), up = day.up(p), dock = day.dock(p)
        const big = low ? girth : Math.min(H * 0.105, W * 0.1)
        // On a phone the sun goes out to the side before it climbs, clear of the words.
        const over = low ? ramp(dock, 0, 0.55) : dock, climb = low ? ramp(dock, 0.3, 1) : dock
        const s: Sky = {
          light, soft: 0.24, lit: day.lit(p), glow: day.glow(p),
          sun: [mix(W * (low ? 0.3 : 0.525), dx, over), mix(mix(H * 1.05, H * (low || 0.56), up), dy, climb), mix(big, dr, dock)],
          fade: 1, lens, pointer: [px, py], cell: 6.5,
        }
        const born = clamp((now - intro) / 900)
        if (born < 1) { const e = 1 - (1 - born) ** 4; s.cell = mix(34, 6.5, e); s.fade = mix(0.8, 1, e) }
        sky.draw(s)
        perform()

        const line = clamp(1 - light, 0, 1) // where ink turns to paper, from the top
        stage.style.setProperty('--line', `${(line * 100).toFixed(2)}%`)
        flips.forEach((f, i) => { const day = tops[i] > line; if ((f.dataset.flip === 'day') !== day) f.dataset.flip = day ? 'day' : 'night' })
        if (nav) { const d = line < 0.04 ? 'day' : 'night'; if (nav.dataset.sky !== d) nav.dataset.sky = d }
        stage.dataset.sun = dock > 0.995 ? 'docked' : 'free'
        const down = p > day.seven + FLIGHT * 0.95
        stage.toggleAttribute('data-landed', down); stage.toggleAttribute('data-flying', p > day.seven + FLIGHT * 0.6 && p < day.seven + FLIGHT + 0.036)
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
          if (sky.ease()) { sky.size(W, H, R, G); measure() } else if (p < 0.02) { stop(); return }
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
        unfold()
        if (p !== want || y < span + 2) ask()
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
      tick(performance.now()); unfold()
      import('./carrier').then(({ company }) => { if (gone || !('live' in el.dataset)) return; crew = company(cast); perform() })
      // Smoke, a tail, somebody typing: eight pictures a second, and only while they can be seen.
      beat = window.setInterval(() => { if (crew && !document.hidden && !frame && -el.getBoundingClientRect().top < span + H * 0.8) { t += 0.125; perform() } }, 125)
      const seen = new ResizeObserver(resize); seen.observe(stage)
      document.fonts?.ready.then(() => !gone && resize())
      window.addEventListener('scroll', scroll, { passive: true })
      document.addEventListener('visibilitychange', ask)
      stage.addEventListener('pointermove', move); stage.addEventListener('pointerleave', out)
      canvas.addEventListener('webglcontextlost', lost)
      const stopAll = () => {
        cancelAnimationFrame(frame); clearInterval(beat); seen.disconnect()
        if (front && page) { delete front.dataset.fold; page.style.clipPath = '' }
        skip.style.transform = skip.style.visibility = ''
        cast.width = cast.height = 0; delete stage.dataset.landed; delete stage.dataset.flying; clock.textContent = '7:00'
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
