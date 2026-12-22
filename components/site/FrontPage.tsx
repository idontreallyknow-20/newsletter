import { Fragment } from 'react'
import type { DailyIssue } from '@/lib/archive'
import { COPY, at, dateText, type Lang } from '@/lib/copy'
import { frontPage } from '@/lib/frontpage'
import { ARTICLES } from '@/lib/articles'
import { minutes } from '@/lib/reading'
import Phrases from './Phrases'
import Press from './Press'

/** The latest issue, printed in front of you, as far as its first section. */
export default function FrontPage({ lang, issues }: { lang: Lang; issues: DailyIssue[] }) {
  const t = COPY[lang].front
  const page = frontPage(issues)
  if (!page) {
    const a = ARTICLES[0]
    return (
      <Press id="today" label={a.title}>
        <p className="folio"><span>{t.noDaily}</span></p>
        <h2 className="lead-h" lang="en-CA"><a className="ink" href={`/issues/${a.slug}`}>{a.title}</a></h2>
        <div className="lead-body" lang="en-CA"><p className="p-intro">{a.intro}</p><a className="btn btn--sun" href={`/issues/${a.slug}`}>{t.read}</a></div>
      </Press>
    )
  }
  const { lead, words, takeaway } = page
  const href = at(lang, `/issues/${lead.slug}`), first = lead.sections[0]

  return (
    <Press id="today" label={lead.subject}>
      <p className="folio"><span>{dateText(lead.date, lang)}</span><span>{t.kicker}</span></p>
      <h2 className="lead-h"><a className="ink" href={href}><Phrases text={lead.subject} lang={lang} /></a></h2>
      <div className="lead-body">
        <p className="p-intro"><span className="ink">{lead.intro}</span></p>
        {first && <div className="p-cols"><h3>{first.heading}</h3>{first.paragraphs.map((p, i) => <Fragment key={i}><p>{p}</p></Fragment>)}</div>}
        <a className="btn btn--sun" href={href}>{t.read}<span className="lead-min">{COPY[lang].issue.minutes(minutes(lead.body))}</span></a>
      </div>
      <div className="lead-side">
        {takeaway.length > 0 && <section className="p-watch" aria-labelledby="watch-h"><h3 id="watch-h">{t.watch}</h3><p>{takeaway.slice(0, 3).map((s, i) => <span key={i}>{i > 0 && lang !== 'zh' ? ' ' : ''}{s}</span>)}</p></section>}
        {words.length > 0 && (
          <section className="p-words" aria-labelledby="words-h">
            <h3 id="words-h">{t.words}</h3>
            <dl>{words.slice(0, 3).map(w => <div key={w.term}><dt>{w.term}</dt><dd>{w.meaning}</dd></div>)}</dl>
            <a className="more" href={at(lang, '/words')}>{t.allWords}</a>
          </section>
        )}
      </div>
    </Press>
  )
}
