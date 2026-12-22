import { Fragment, type ReactNode } from 'react'
import type { DailyIssue } from '@/lib/archive'
import { COPY, at, dateText, isoDate, torontoDate, type Lang } from '@/lib/copy'
import type { Cover } from '@/lib/covers'
import { frontPage } from '@/lib/frontpage'
import { ARTICLES } from '@/lib/articles'
import { minutes } from '@/lib/reading'
import Phrases from './Phrases'
import Sky, { skyOn } from './Sky'

/** The sheet that was folded under the carrier's arm: Sunrise opens it on the way down. */
function Sheet({ label, children }: { label: string; children: ReactNode }) {
  return <section className="front" id="today" aria-label={label}><div className="front-in">{children}<i className="front-fold" aria-hidden="true" /><i className="front-fold" aria-hidden="true" /></div></section>
}

/** The issue's own picture under that morning's sky, moving as the page goes by. The headline beside it is the link that is read out. */
function Picture({ href, date, cover }: { href: string; date: string; cover?: Cover }) {
  return cover ? <a className="lead-pic" href={href} tabIndex={-1} aria-hidden="true"><Sky sky={skyOn(date)} date={date} cover={cover} /></a> : null
}

/** The latest issue, printed in front of you, as far as its first section. */
export default function FrontPage({ lang, issues, cover }: { lang: Lang; issues: DailyIssue[]; cover?: Cover }) {
  const t = COPY[lang].front
  const page = frontPage(issues)
  if (!page) {
    const a = ARTICLES[0]
    return (
      <Sheet label={a.title}>
        <p className="folio"><span>{t.noDaily}</span></p>
        <h2 className="lead-h" lang="en-CA"><a href={`/issues/${a.slug}`}>{a.title}</a></h2>
        <Picture href={`/issues/${a.slug}`} date={isoDate(a.date)} cover={cover} />
        <div className="lead-body" lang="en-CA"><p className="p-intro">{a.intro}</p><a className="btn btn--sun" href={`/issues/${a.slug}`}>{t.read}</a></div>
      </Sheet>
    )
  }
  const { lead, words, takeaway } = page
  // "Watch for this tomorrow" is only worth printing while tomorrow is still ahead.
  const fresh = (Date.parse(torontoDate()) - Date.parse(lead.date)) / 864e5 <= 2
  const href = at(lang, `/issues/${lead.slug}`), first = lead.sections[0]

  return (
    <Sheet label={lead.subject}>
      <p className="folio"><span>Daily Brief</span><span>{dateText(lead.date, lang)}</span></p>
      <h2 className="lead-h"><a href={href}><Phrases text={lead.subject} lang={lang} /></a></h2>
      <Picture href={href} date={lead.date} cover={cover} />
      <div className="lead-body">
        <p className="p-intro">{lead.intro}</p>
        {first && <div className="p-cols"><h3>{first.heading}</h3>{first.paragraphs.map((p, i) => <Fragment key={i}><p>{p}</p></Fragment>)}</div>}
        <a className="btn btn--sun" href={href}>{t.read}<span className="lead-min">{COPY[lang].issue.minutes(minutes(lead.body))}</span></a>
      </div>
      <div className="lead-side">
        {fresh && takeaway.length > 0 && <section className="p-watch" aria-labelledby="watch-h"><h3 id="watch-h">{t.watch}</h3><p>{takeaway.slice(0, 3).map((s, i) => <span key={i}>{i > 0 && lang !== 'zh' ? ' ' : ''}{s}</span>)}</p></section>}
        {words.length > 0 && (
          <section className="p-words" aria-labelledby="words-h">
            <h3 id="words-h">{t.words}</h3>
            <dl>{words.slice(0, 3).map(w => <div key={w.term}><dt>{w.term}</dt><dd>{w.meaning}</dd></div>)}</dl>
            <a className="more" href={at(lang, '/words')}>{t.allWords}</a>
          </section>
        )}
      </div>
    </Sheet>
  )
}
