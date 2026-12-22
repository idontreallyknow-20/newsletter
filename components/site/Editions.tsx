import { COPY, dateText, type Lang } from '@/lib/copy'
import { parseIssue, plain } from '@/lib/frontpage'
import type { DailyIssue } from '@/lib/archive'
import Seam from './Seam'

/** The first paragraphs of an issue, in the order both editions share. */
function parts(lang: Lang, issue: DailyIssue) {
  const zh = lang === 'zh', { intro, sections } = parseIssue(zh ? issue.bodyZh! : issue.body)
  return [
    <><span className="when">{dateText(issue.date, lang)}</span><h3>{zh ? issue.subjectZh : issue.subject}</h3></>,
    <p className="ed-intro" key="i">{plain(intro.join(' '))}</p>,
    ...sections.slice(0, 2).map(s => <div key={s.heading}><h4>{s.heading}</h4><p>{plain(s.paragraphs[0] ?? '')}</p></div>),
  ]
}

/** The same morning, printed twice, paragraph beside paragraph. Only the line between them is a script. */
export default function Editions({ lang, issue }: { lang: Lang; issue: DailyIssue }) {
  const t = COPY[lang].editions
  return (
    <section className="ed" aria-labelledby="ed-h">
      <div className="ed-head"><h2 id="ed-h">{t.title}</h2><p>{t.body}</p></div>
      <Seam slug={issue.slug} labels={{ slider: t.slider, en: t.readEn, zh: t.readZh }}>
        <article className="ed-col ed-en" lang="en-CA">{parts('en', issue).map((p, i) => <div key={i}>{p}</div>)}</article>
        <div className="ed-col ed-zh" lang="zh-CN" inert>{parts('zh', issue).map((p, i) => <div key={i}>{p}</div>)}</div>
      </Seam>
    </section>
  )
}
