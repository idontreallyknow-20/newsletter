'use client'

import { useState } from 'react'
import { COPY, dateText, type Lang } from '@/lib/copy'
import { parseIssue, plain } from '@/lib/frontpage'
import type { DailyIssue } from '@/lib/archive'

function Page({ lang, issue }: { lang: Lang; issue: DailyIssue }) {
  const zh = lang === 'zh'
  const { intro, sections } = parseIssue(zh ? issue.bodyZh! : issue.body)
  return (
    <article lang={zh ? 'zh-CN' : 'en-CA'}>
      <p className="when">{dateText(issue.date, lang)}</p>
      <h3>{zh ? issue.subjectZh : issue.subject}</h3>
      <p className="ed-intro">{plain(intro.join(' '))}</p>
      <h4>{sections[0]?.heading}</h4>
      <p>{plain(sections[0]?.paragraphs[0] ?? '')}</p>
      <h4>{sections[1]?.heading}</h4>
      <p>{plain(sections[1]?.paragraphs[0] ?? '')}</p>
    </article>
  )
}

/** The same morning, printed twice, with a line you can pull across. */
export default function Editions({ lang, issue }: { lang: Lang; issue: DailyIssue }) {
  const t = COPY[lang].editions
  const [at, setAt] = useState(lang === 'zh' ? 40 : 58)
  return (
    <section className="ed" aria-labelledby="ed-h">
      <div className="ed-head"><h2 id="ed-h">{t.title}</h2><p>{t.body}</p>
        <p className="ed-links"><a className="btn btn--line" href={`/issues/${issue.slug}`} lang="en" hrefLang="en-CA">{t.readEn}</a><a className="btn btn--line" href={`/zh/issues/${issue.slug}`} lang="zh-CN" hrefLang="zh-CN">{t.readZh}</a></p>
      </div>
      <div className="ed-stage" style={{ ['--at' as string]: `${at}%` }}>
        <div className="ed-page ed-en"><Page lang="en" issue={issue} /></div>
        <div className="ed-page ed-zh" inert><Page lang="zh" issue={issue} /></div>
        <input type="range" min={0} max={100} step={1} value={at} onChange={e => setAt(Number(e.target.value))} aria-label={t.slider} aria-valuetext={`English ${at}%, 中文 ${100 - at}%`} />
        <span className="ed-line" aria-hidden="true"><i /></span>
      </div>
    </section>
  )
}
