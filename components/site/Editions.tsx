'use client'

import { useState } from 'react'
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
  // Too thin to read is closed.
  const seam = at < 24 ? 0 : at > 76 ? 100 : at
  return (
    <section className="ed" aria-labelledby="ed-h">
      <div className="ed-head"><h2 id="ed-h">{t.title}</h2><p>{t.body}</p></div>
      <div className="ed-stage" data-only={seam === 0 ? 'zh' : seam === 100 ? 'en' : undefined} style={{ ['--at' as string]: `${seam}%` }}>
        <article className="ed-col ed-en" lang="en-CA">{parts('en', issue).map((p, i) => <div key={i}>{p}</div>)}</article>
        <div className="ed-col ed-zh" lang="zh-CN" inert>{parts('zh', issue).map((p, i) => <div key={i}>{p}</div>)}</div>
        <input type="range" min={0} max={100} step={1} value={at} onChange={e => setAt(Number(e.target.value))} aria-label={t.slider} aria-valuetext={`English ${seam}%, 中文 ${100 - seam}%`} />
        <div className="ed-links"><span lang="en">{seam > 0 && <a href={`/issues/${issue.slug}`} hrefLang="en-CA">{t.readEn}</a>}</span><span lang="zh-CN">{seam < 100 && <a href={`/zh/issues/${issue.slug}`} hrefLang="zh-CN">{t.readZh}</a>}</span></div>
        <span className="ed-line" aria-hidden="true"><i /></span>
      </div>
    </section>
  )
}
