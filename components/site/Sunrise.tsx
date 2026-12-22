'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import type { Shot, Rest } from './carrier'
import { FLIGHT, clamp, dawn, mix, ramp } from './dawn'
import type { Sky } from './halftone'
import { savePlace, savedPlace, under } from './place'
import type { Box } from './street'

export interface Moment { at: number; text: string }

function clockParts(m: number) { const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(Math.floor(m) % 60).padStart(2, '0')}` }

/**
 * The top of the front page. It is a finished page without this file: this only
 * takes the picture away, prints a live one, and ties the clock and the street to
 * the scroll. Anyone who asked for less motion, or whose window or machine can't
 * carry the scroll, gets one print of the sunrise made for their window, and a
 * button where the live one can run.
 * A window that grows, or a phone turned back upright, gets the live one again.
 * The paper thrown at 7:00 lands under the latest headline, and opens into the
 * page below as that page comes up.
 */
export default function Sunrise({ moments, sunrise, children }: { moments: Moment[]; sunrise: number; children: ReactNode }) {
  const root = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = root.current!
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) { el.dataset.still = ''; return }
    let stop = () => {}, gone = false, slow = false
    // Where the reader is: 0 to 1 through the morning, 1 to 2 while the stage leaves the screen, 2 once it has left.
    // Past it, the words a third of the way down the window are the place, because the page below is set again at every width.
    let place = 0, seated = false, line: { on: Element; at: number } | null = null, turning = 0, wide = window.innerWidth
    const front = document.querySelector<HTMLElement>('.front')
    const mark = () => { const y = window.innerHeight / 3, on = under(window.innerWidth / 2, y), box = on?.getBoundingClientRect(); line = on && box ? { on, at: (y - box.top) / (box.height || 1) } : null }
    // From the moment a phone turns, the scroll is where the browser left it and not where the reader was.
    const turn = () => { if (window.innerWidth !== wide) { wide = window.innerWidth; turning = performance.now() + 500 } }

    const store = () => { if (document.hidden && ('live' in el.dataset || 'held' in el.dataset)) savePlace(place) }

    // `small`: the window can't carry the live one, so a bigger window is worth another look.
    const swap = (held: boolean, asked = false, small = false) => { stop(); begin(held, asked, small) }
    const begin = (held: boolean, asked = false, small = false): Promise<void> => import('./halftone').then(({ printSky }) => {
      if (gone) return
      const canvas = el.querySelector('canvas')!
      const forced = new URLSearchParams(window.location.search).get('sky') === 'on' // for testing on a machine without a graphics card
      const sky = printSky(canvas, forced || held)
      if (!sky) { el.dataset.still = ''; return }
      const was = seated ? null : savedPlace(), past = el.getBoundingClientRect().bottom <= 0
      // The scripts came after the reader had set off, not back to where they were. The live one is taller and would move the page under them, so this visit keeps the print.
      if (!held && !asked && !seated && was === null && window.scrollY > 8 && !(past && (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type !== 'navigate')) return begin(true)
      if (was !== null) { place = was; seated = true } else if (!seated && past) { place = 2; mark(); seated = true } // came back to a page already scrolled past this
      el.toggleAttribute('data-live', !held); el.toggleAttribute('data-still', held); el.toggleAttribute('data-held', held)
      const find = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!
      const stage = find('.sun-stage'), dot = find('.mark-day .dot'), ground = find('.sun-ground'), words = find('.sun-words'), clock = find('.sun-clock b'), half = find('.sun-clock i'), says = find('.sun-says'), skip = find('.sun-skip'), cast = find<HTMLCanvasElement>('.sun-cast')
      const page = front?.querySelector<HTMLElement>('.front-in'), folds = front?.querySelectorAll<HTMLElement>('.front-fold')
      let crew: { draw(s: Shot, dpr: number): void } | undefined, beat = 0, t = 0, top = 0, k = 1, rest: Rest = { x: 0, y: 0, w: 0, h: 0 }, lid = rest, crease = 0, folded = '', slid = 0
      const caption = says.textContent, risen = clockParts(sunrise) // what the still picture shows
      const flips = [...el.querySelectorAll<HTMLElement>('[data-flip]')]
      const nav = document.querySelector<HTMLElement>('.head')
      let W = 0, H = 0, R = 0, G = 0, low = 0, girth = 0, span = 1, still: Box[] = [], dx = 0, dy = 0, dr = 0, tops: number[] = [], rows: [number, number][] = []
      let want = 0, p = -1, frame = 0, spoke = -1
      let intro = performance.now(), lens = 0, lensTo = 0, px = 0, py = 0
      const day = dawn(moments[0].at, sunrise)
      const instead = (small: boolean) => swap(true, false, small && !reduce.matches) // the print, when the live one can't run here

      // The opening is several screens tall when it is live and one when it isn't. Whoever is in it stays at the same moment, and whoever is past it stays on the same line.
      let tall = 0
      const keep = () => {
        const y = -el.getBoundingClientRect().top, run = held ? 0 : span
        if (el.offsetHeight !== tall || performance.now() < turning) return
        place = y > run + 1 ? Math.min(2, 1 + (y - run) / stage.offsetHeight) : held ? (place > 1 ? 0 : place) : clamp(y / run)
        if (place === 2) mark(); else line = null
      }
      const seat = () => {
        tall = el.offsetHeight; turning = 0
        // What was there may not be printed at this width. What holds it is.
        while (line && !line.on.getClientRects().length) line = line.on.parentElement && { on: line.on.parentElement, at: line.at }
        const box = (line?.on ?? el).getBoundingClientRect(), run = held ? 0 : span
        const by = line ? box.top + line.at * box.height - window.innerHeight / 3 : place < 2 ? box.top + Math.min(place, 1) * run + Math.max(0, place - 1) * stage.offsetHeight : 0
        if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: 'instant' })
      }
      const settle = () => { if (seated && !asked) seat(); seated = true; tall = el.offsetHeight; keep() }
      const spare = () => stage.getBoundingClientRect().bottom - words.getBoundingClientRect().bottom - ground.offsetHeight
      const fits = () => spare() >= 24 && el.offsetHeight - stage.offsetHeight >= 200

      // On a phone the sun waits below the form, and the form gets taller while somebody signs up.
      const wait = (s: DOMRect, end: number, free: number) => { low = s.width < 641 ? (end - s.top + free * 0.45) / s.height : 0; girth = Math.max(28, Math.min(s.width * 0.2, free * 0.42)) }

      // Where the form is now, which changes while somebody types.
      const cover = () => { const s = stage.getBoundingClientRect(), f = find('.sun-form').getBoundingClientRect(); lid = { x: f.left - s.left, y: f.top - s.top, w: f.width, h: f.height } }

      const measure = () => {
        const s = stage.getBoundingClientRect(), d = dot.getBoundingClientRect()
        const g = ground.offsetHeight, end = words.getBoundingClientRect().bottom, free = Math.max(held ? 24 : 0, spare())
        // The words don't fit on one screen: this reader gets the finished page, which grows with them.
        if (!held && !fits()) return false
        // Where the form sits under the headline, the sun waits below it, over lower roofs.
        const r = Math.max(48, s.width < 641 ? free * 0.6 : free - 12)
        wait(s, end, free)
        // As wide as the letters, not as the column.
        const ink = document.createRange(); ink.selectNodeContents(find('.sun-title h1'))
        const letters = [ink.getBoundingClientRect(), find('.sun-title p span').getBoundingClientRect()].filter(b => b.width), form = find('.sun-form').getBoundingClientRect()
        const x0 = Math.min(...letters.map(b => b.left)), y0 = Math.min(...letters.map(b => b.top))
        const quiet: Box[] = [[x0 - s.left, y0 - s.top, Math.max(...letters.map(b => b.right)) - x0, Math.max(...letters.map(b => b.bottom)) - y0], [form.left - s.left, form.top - s.top, form.width, form.height]]
        const fresh = Math.abs(s.width - W) > 1 || Math.abs(s.height - H) > 1 || Math.abs(r - R) > 8 || Math.abs(g - G) > 4 || quiet.some((q, i) => q.some((v, j) => Math.abs(v - (still[i]?.[j] ?? -99)) > 8))
        W = s.width; H = s.height; R = r; G = g; still = quiet
        span = Math.max(1, el.offsetHeight - H)
        dx = d.left + d.width / 2 - s.left; dy = d.top + d.height / 2 - s.top; dr = d.width / 2
        tops = flips.map(f => f.getBoundingClientRect().top - s.top)
        const set = document.createRange(); set.selectNodeContents(find('.sun-title h1').lastChild!)
        rows = [...set.getClientRects(), ...find('.sun-title p span').getClientRects()].map(b => [b.top - s.top, b.bottom - s.top])
        if (fresh) sky.size(W, H, R, G, quiet)
        cover()
        k = clamp(Math.min(free - 8, H * 0.145) / 71, 0.8, 3)
        top = Math.max(0, H - G - Math.max(R * 1.15, k * 96))
        const a = { left: skip.offsetLeft + s.left, top: ground.offsetTop + skip.offsetTop + s.top, right: skip.offsetLeft + skip.offsetWidth + s.left }, pad = W < 901 ? 0 : 20, x = a.left - s.left - (W < 901 ? 10 : pad)
        rest = { x, y: a.top - s.top - 4, w: a.right - s.left + (W < 901 ? 10 : pad) - x, h: H - (a.top - s.top) + 4 }
        const m = sky.scale(), cw = Math.round(W * m), ch = Math.round((H - top) * m)
        if (cast.width !== cw || cast.height !== ch) { cast.width = cw; cast.height = ch }
        cast.style.top = `${top}px`; cast.style.height = `${H - top}px` // a taller stage moves it, even where it keeps its size
        if (front && page) crease = page.querySelector('h2')!.getBoundingClientRect().bottom - front.getBoundingClientRect().top + 14
        return true
      }
      const perform = () => crew?.draw({ p: held ? Math.max(p, day.seven + FLIGHT * 1.4) : p, seven: day.seven, light: day.light(p), t, W, top, k, plan: sky.plan, rest: slid && W > 900 ? { ...rest, y: rest.y + slid } : rest, lid }, sky.scale())

      // The paper in the corner is the page below, folded. It opens as it comes up.
      const unfold = () => {
        if (!front || !page || !folds) return
        const seen = window.innerHeight - front.getBoundingClientRect().top, wide = ramp(seen, 0, H * 0.42), lag = ramp(seen, H * 0.05, H * 0.5), down = ramp(seen, Math.min(crease, H * 0.6), Math.min(crease, H * 0.6) + H * 0.24)
        // The folded end is drawn down into the open sheet, so the headline is never there twice. Where it lies under the clock and not beside it, the whole street goes down with it, or its place would be left empty.
        const slip = ramp(seen, H * 0.06, H * 0.3) * (rest.h + 4)
        if (slip !== slid) { slid = slip; const by = slip ? `translateY(${slip.toFixed(1)}px)` : '', under = W < 901; stage.style.transform = under ? by : ''; skip.style.transform = under ? '' : by; skip.style.visibility = !under && slip > rest.h ? 'hidden' : ''; if (!under) perform() }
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
        const minutes = held ? sunrise : day.minutes(p), light = day.light(p), up = day.up(p), dock = day.dock(p)
        const big = low ? girth : Math.min(H * 0.105, W * 0.1)
        // On a phone the sun goes out to the side before it climbs, clear of the words.
        const over = low ? ramp(dock, 0, 0.55) : dock, climb = low ? ramp(dock, 0.3, 1) : dock
        const s: Sky = {
          light, soft: 0.24, lit: day.lit(p), glow: day.glow(p),
          sun: [mix(W * (low ? 0.3 : 0.525), dx, over), mix(mix(H * 1.05, H * (low || 0.56), up), dy, climb), mix(big, dr, dock)],
          fade: 1, lens, pointer: [px, py], cell: 6.5,
        }
        const line = clamp(1 - light, 0, 1) // where ink turns to paper, from the top
        // The headline changes ink a line at a time, and the print behind it with it.
        const next = rows.findIndex(([a, b]) => (a + b) / 2 > line * H)
        s.turn = next < 0 ? H : next ? (rows[next - 1][1] + rows[next][0]) / 2 : 0
        const born = clamp((now - intro) / 900)
        if (born < 1) { const e = 1 - (1 - born) ** 4; s.cell = mix(34, 6.5, e); s.fade = mix(0.8, 1, e) }
        sky.draw(s)
        perform()

        stage.style.setProperty('--line', `${(line * 100).toFixed(2)}%`)
        flips.forEach((f, i) => f.style.setProperty('--turn', `${(s.turn! - tops[i]).toFixed(1)}px`))
        if (nav) { const d = line < 0.04 ? 'day' : 'night'; if (nav.dataset.sky !== d) nav.dataset.sky = d }
        stage.dataset.sun = dock > 0.995 ? 'docked' : 'free'
        const down = !!crew && (held || p > day.seven + FLIGHT * 0.95) // ink only where there is paper under it
        stage.toggleAttribute('data-landed', down); stage.toggleAttribute('data-flying', !held && p > day.seven + FLIGHT * 0.6 && p < day.seven + FLIGHT + 0.036)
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
          if (sky.ease()) { sky.size(W, H, R, G, still); measure() } else if (p < 0.02) { slow = true; instead(false); return }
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
        keep(); unfold()
        if (p !== want || y < span + 2) ask()
      }
      const resize = () => { const w = W; if (!measure()) { instead(true); return } if (W !== w || el.offsetHeight !== tall) seat(); scroll(); ask() }
      const move = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return
        const r = stage.getBoundingClientRect()
        px = e.clientX - r.left; py = e.clientY - r.top
        const over = (e.target as Element).closest('a,button,input,form,label')
        lensTo = over || py > H ? 0 : 1; ask()
      }
      const out = () => { lensTo = 0; ask() }
      /** Back to the page as it was printed. */
      const undress = () => {
        cast.width = cast.height = 0; delete stage.dataset.landed; delete stage.dataset.flying; delete stage.dataset.sun
        clock.textContent = risen; half.textContent = 'AM'; says.textContent = caption
        stage.style.removeProperty('--line'); flips.forEach(f => f.style.removeProperty('--turn'))
        if (nav) delete nav.dataset.sky
      }
      const lost = (e: Event) => { e.preventDefault(); delete el.dataset.live; el.dataset.still = ''; stopAll() }

      if (held) {
        // Would the live one fit? Tried on for size without being drawn.
        const could = () => {
          const was = el.dataset.play
          delete el.dataset.held; delete el.dataset.still; delete el.dataset.play; el.dataset.live = ''
          const ok = fits()
          delete el.dataset.live; el.dataset.held = el.dataset.still = ''
          if (was !== undefined) el.dataset.play = ''
          return ok
        }
        // The sunrise, with the paper on the step.
        p = day.rise; intro = -1e9
        const hold = () => { el.toggleAttribute('data-play', (forced || (!sky.soft && !slow)) && could()); measure(); draw(0) }
        hold()
        import('./carrier').then(({ company }) => { if (gone || !('held' in el.dataset)) return; crew = company(cast); hold() }).catch(() => {})
        const seen = new ResizeObserver(() => { hold(); tall = el.offsetHeight }), dark = (e: Event) => { e.preventDefault(); stop(); el.dataset.still = '' }
        seen.observe(stage); seen.observe(words); document.fonts?.ready.then(() => !gone && 'held' in el.dataset && hold())
        canvas.addEventListener('webglcontextlost', dark)
        // Only once the window has stopped moving, so it never flickers between the two.
        let settled = 0
        const again = () => {
          clearTimeout(settled)
          settled = window.setTimeout(() => {
            if (!reduce.matches && could()) swap(false)
          }, 200)
        }
        if (small) window.addEventListener('resize', again)
        settle()
        window.addEventListener('scroll', keep, { passive: true })
        stop = () => { clearTimeout(settled); window.removeEventListener('resize', again); window.removeEventListener('scroll', keep); seen.disconnect(); canvas.removeEventListener('webglcontextlost', dark); undress(); delete el.dataset.held; delete el.dataset.play }
        return
      }
      if (!measure()) { delete el.dataset.live; begin(true, false, !reduce.matches); return }
      settle()
      // The button plays the whole morning by itself, until the reader takes over.
      let playing = 0
      const leave = () => cancelAnimationFrame(playing), hands = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
      if (asked) {
        window.scrollTo({ top: 0, behavior: 'instant' })
        const from = performance.now() + 500
        const run = (now: number) => { const q = clamp((now - from) / 11000); window.scrollTo({ top: q * span, behavior: 'instant' }); if (q < 1) playing = requestAnimationFrame(run) }
        playing = requestAnimationFrame(run)
        hands.forEach(h => window.addEventListener(h, leave, { passive: true, once: true }))
      }
      want = clamp(-el.getBoundingClientRect().top / span); p = want
      if (p > 0.02) intro = -1e9
      tick(performance.now()); unfold()
      import('./carrier').then(({ company }) => { if (gone || !('live' in el.dataset)) return; crew = company(cast); ask() }).catch(() => {})
      // Smoke, a tail, somebody typing: eight pictures a second, and only while they can be seen.
      beat = window.setInterval(() => { if (crew && !document.hidden && !frame && -el.getBoundingClientRect().top < span + H * 0.8) { t += 0.125; perform() } }, 125)
      // The answer to a sign-up is taller than the form. Where it still pushes the clock off the screen, the finished page grows with it.
      const spoken = () => { cover(); perform(); const free = spare(); if (free >= 0) { wait(stage.getBoundingClientRect(), words.getBoundingClientRect().bottom, free); ask() } else if (!words.querySelector('form')?.contains(document.activeElement)) instead(true) }
      const blur = (e: FocusEvent) => { if (!words.contains(e.relatedTarget as Node | null)) spoken() }
      const seen = new ResizeObserver(e => (e.some(x => x.target !== words) ? resize() : spoken())); seen.observe(words); seen.observe(stage); seen.observe(el) // the stage has a least height, so a window dragged short may change only the section
      document.fonts?.ready.then(() => !gone && resize())
      window.addEventListener('scroll', scroll, { passive: true })
      document.addEventListener('visibilitychange', ask)
      words.addEventListener('focusout', blur); stage.addEventListener('pointermove', move); stage.addEventListener('pointerleave', out)
      canvas.addEventListener('webglcontextlost', lost)
      const stopAll = () => {
        leave(); hands.forEach(h => window.removeEventListener(h, leave)); cancelAnimationFrame(frame); clearInterval(beat); seen.disconnect()
        if (front && page) { delete front.dataset.fold; page.style.clipPath = '' }
        stage.style.transform = skip.style.transform = skip.style.visibility = ''
        undress()
        window.removeEventListener('scroll', scroll); document.removeEventListener('visibilitychange', ask)
        words.removeEventListener('focusout', blur); stage.removeEventListener('pointermove', move); stage.removeEventListener('pointerleave', out)
      }
      stop = () => { canvas.removeEventListener('webglcontextlost', lost); stopAll(); delete el.dataset.live; el.dataset.still = '' }
    }).catch(() => { el.dataset.still = '' })
    begin(reduce.matches)
    window.addEventListener('resize', turn); document.addEventListener('visibilitychange', store)

    const play = () => swap(false, true), button = el.querySelector('.sun-play')
    const change = () => swap(reduce.matches)
    button?.addEventListener('click', play)
    reduce.addEventListener('change', change)
    return () => { gone = true; window.removeEventListener('resize', turn); document.removeEventListener('visibilitychange', store); reduce.removeEventListener('change', change); button?.removeEventListener('click', play); stop() }
  }, [moments, sunrise])

  return <section ref={root} className="sun" aria-label="Daily Brief">{children}</section>
}
