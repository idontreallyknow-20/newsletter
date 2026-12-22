import { COPY, dateText, type Lang } from '@/lib/copy'
import { parseIssue, plain } from '@/lib/frontpage'
import type { DailyIssue } from '@/lib/archive'
import Seam from './Seam'

/** The top of an issue: when, what and the first paragraph. The rest is printed further up the page. */
function parts(lang: Lang, issue: DailyIssue) {
  const zh = lang === 'zh', { intro } = parseIssue(zh ? issue.bodyZh! : issue.body)
  return [
    <><span className="when">{dateText(issue.date, lang)}</span><h3>{zh ? issue.subjectZh : issue.subject}</h3></>,
    <p className="ed-intro" key="i">{plain(intro[0] ?? '')}</p>,
  ]
}

/** The same morning, printed twice, paragraph beside paragraph. Only the line between them is a script. */
export default function Editions({ lang, issue }: { lang: Lang; issue: DailyIssue }) {
  const t = COPY[lang].editions
  return (
    <section className="ed" aria-labelledby="ed-h">
      <div className="ed-head"><h2 id="ed-h">{t.title}</h2><p>{t.body}<span className="js">{lang === 'zh' ? '' : ' '}{t.drag}</span></p></div>
      <Seam lang={lang} slug={issue.slug} labels={{ slider: t.slider, en: t.readEn, zh: t.readZh }} en={parts('en', issue).map((p, i) => <div key={i}>{p}</div>)} zh={parts('zh', issue).map((p, i) => <div key={i}>{p}</div>)} />
    </section>
  )
}
