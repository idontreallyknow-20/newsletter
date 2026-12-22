'use client'

import { useRef, useState, type PointerEvent } from 'react'
import { COPY, dateText, type Lang } from '@/lib/copy'
import { parseIssue, plain } from '@/lib/frontpage'
import type { DailyIssue } from '@/lib/archive'

/** The first paragraphs of an issue, in the order both editions share. */
function parts(lang: Lang, issue: DailyIssue) {
  const zh = lang === 'zh', { intro, sections } = parseIssue(zh ? issue.bodyZh! : issue.body)
  return [
    <><span className="when">{dateText(issue.date, lang)}</span><h3>{zh ? issue.subjectZh : issue.subject}</h3></>,
    <p className="ed-intro" key="i">{plain(intro.join(' '))}</p>,
    ...sections.slice(0, 2).map(s => <div key={s.heading}><h4>{s.heading}</h4><p>{plain(s.paragraphs[0] ?? '')}</p></div>),
  ]
}

/** The same morning, printed twice, paragraph beside paragraph, with a line you can pull across. */
export default function Editions({ lang, issue }: { lang: Lang; issue: DailyIssue }) {
  const t = COPY[lang].editions
  const [at, setAt] = useState(50)
  // Too thin to read is closed, and the keys never pass through that part.
  const [SHUT, OPEN] = [22, 78], seam = at <= SHUT ? 0 : at >= OPEN ? 100 : at
  const grip = useRef<{ x: number; y: number; on: boolean } | null>(null)
  const place = (e: PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); setAt(Math.round(Math.max(SHUT, Math.min(OPEN, ((e.clientX - b.left) / b.width) * 100)))) }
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
    <section className="ed" aria-labelledby="ed-h">
      <div className="ed-head"><h2 id="ed-h">{t.title}</h2><p>{t.body}</p></div>
      <div className="ed-stage" data-only={seam === 0 ? 'zh' : seam === 100 ? 'en' : undefined} style={{ ['--at' as string]: `${seam}%` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { grip.current = null }}>
        <article className="ed-col ed-en" lang="en-CA">{parts('en', issue).map((p, i) => <div key={i}>{p}</div>)}</article>
        <div className="ed-col ed-zh" lang="zh-CN" inert>{parts('zh', issue).map((p, i) => <div key={i}>{p}</div>)}</div>
        <input type="range" min={SHUT} max={OPEN} step={4} value={at} onChange={e => setAt(Number(e.target.value))} aria-label={t.slider} aria-valuetext={`English ${seam}%, 中文 ${100 - seam}%`} />
        <div className="ed-links"><span lang="en">{seam > 0 && <a href={`/issues/${issue.slug}`} hrefLang="en-CA">{t.readEn}</a>}</span><span lang="zh-CN">{seam < 100 && <a href={`/zh/issues/${issue.slug}`} hrefLang="zh-CN">{t.readZh}</a>}</span></div>
        <span className="ed-line" aria-hidden="true"><i /></span>
      </div>
    </section>
  )
}
