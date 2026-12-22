'use client'

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { Lang } from '@/lib/copy'

/** Two editions side by side, with a line you can pull across. A screen reader gets one of them: the page's own until the line moves, then the one with more room. */
export default function Seam({ lang, slug, labels, en, zh }: { lang: Lang; slug: string; labels: { slider: string; en: string; zh: string }; en: ReactNode; zh: ReactNode }) {
  const [at, setAt] = useState(50)
  // Too thin to read is closed, and the keys never pass through that part.
  const [SHUT, OPEN] = [22, 78], seam = at <= SHUT ? 0 : at >= OPEN ? 100 : at, read = at === 50 ? lang : at > 50 ? 'en' : 'zh'
  // As tall as the two pages are side by side, and it stays so while the line moves. A new width sets them again.
  const stage = useRef<HTMLDivElement>(null)
  const hold = () => { const el = stage.current!; el.style.height ||= `${el.offsetHeight}px` }
  useEffect(() => {
    let wide = window.innerWidth
    const turn = () => { if (window.innerWidth !== wide) { wide = window.innerWidth; stage.current!.style.height = '' } }
    window.addEventListener('resize', turn)
    return () => window.removeEventListener('resize', turn)
  }, [])
  const grip = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const place = (e: PointerEvent<HTMLElement>) => { hold(); const b = e.currentTarget.getBoundingClientRect(); setAt(Math.round(Math.max(SHUT, Math.min(OPEN, ((e.clientX - b.left) / b.width) * 100)))) }
  const down = (e: PointerEvent<HTMLElement>) => { if (e.button === 0 && !(e.target as Element).closest('a')) grip.current = { x: e.clientX, y: e.clientY, on: false } }
  // A finger on its way down the page is not asking for Chinese: wait until it goes sideways.
  const move = (e: PointerEvent<HTMLElement>) => {
    const g = grip.current
    if (!g) return
    const dx = Math.abs(e.clientX - g.x), dy = Math.abs(e.clientY - g.y)
    if (!g.on) {
      if (Math.max(dx, dy) < (e.pointerType === 'mouse' ? 3 : 8)) return
      if (e.pointerType !== 'mouse' && dx < dy * 1.2) { grip.current = null; return }
      g.on = true; e.currentTarget.setPointerCapture(e.pointerId)
    }
    place(e)
  }
  // A press without a drag puts the line there.
  const up = (e: PointerEvent<HTMLElement>) => { if (grip.current && !grip.current.on) place(e); grip.current = null }
  return (
    <div ref={stage} className="ed-stage" data-only={seam === 0 ? 'zh' : seam === 100 ? 'en' : undefined} style={{ ['--at' as string]: `${seam}%` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { grip.current = null }}>
      <article className="ed-col ed-en" lang="en-CA" inert={read !== 'en'}>{en}</article>
      <article className="ed-col ed-zh" lang="zh-CN" inert={read !== 'zh'}>{zh}</article>
      <input type="range" min={SHUT} max={OPEN} step={4} value={at} onChange={e => { hold(); setAt(Number(e.target.value)) }} aria-label={labels.slider} aria-valuetext={`English ${seam}%, 中文 ${100 - seam}%`} />
      <div className="ed-links"><span lang="en">{seam > 0 && <a href={`/issues/${slug}`} hrefLang="en-CA">{labels.en}</a>}</span><span lang="zh-CN">{seam < 100 && <a href={`/zh/issues/${slug}`} hrefLang="zh-CN">{labels.zh}</a>}</span></div>
      <span className="ed-line" aria-hidden="true"><i /></span>
    </div>
  )
}
