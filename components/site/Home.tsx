import { dailyIssues, type DailyIssue } from '@/lib/archive'
import { ARTICLES } from '@/lib/articles'
import { COPY, at, dateText, home, isoDate, type Lang } from '@/lib/copy'
import { parseIssue, plain } from '@/lib/frontpage'
import { photoMap, type Pictured } from '@/lib/photos'
import { minutes } from '@/lib/reading'
import { topicName } from '@/lib/topics'
import Footer from './Footer'
import Header from './Header'
import Photo from './Photo'
import Phrases from './Phrases'
import SubscribeForm from './SubscribeForm'
import Who from './Who'
import { opening } from './entry'

const RECENT = 6

/** The newest issue, open at the top: what it says first, and what else is in it. */
function Lead({ lang, issue, pictured }: { lang: Lang; issue: DailyIssue; pictured: Pictured }) {
  const t = COPY[lang], { intro, sections } = parseIssue(issue.body), href = at(lang, `/issues/${issue.slug}`)
  return (
    <article className="lead" aria-labelledby="lead-h">
      <a className="lead-pic" href={href} tabIndex={-1} aria-hidden="true"><Photo photo={pictured.photo} lang={lang} sizes="(max-width: 860px) 100vw, 660px" first /></a>
      <div className="lead-say">
        <p className="lead-when">{t.front.kicker}<time dateTime={issue.date}>{dateText(issue.date, lang, { weekday: 'long', month: 'long', day: 'numeric' })}</time></p>
        <p className="topic">{topicName(pictured.topic, lang)}</p>
        <h2 id="lead-h"><a href={href}><Phrases text={issue.subject} lang={lang} /></a></h2>
        <p className="lead-intro">{plain(intro[0] ?? '')}</p>
        {sections.length > 1 && <div className="lead-in"><h3>{t.front.inside}</h3><ul>{sections.map(s => <li key={s.heading}><Phrases text={s.heading} lang={lang} /></li>)}</ul></div>}
        <p className="lead-go"><a className="more" href={href}>{t.front.read}</a><span>{t.issue.minutes(minutes(issue.body))}</span></p>
      </div>
    </article>
  )
}

export default async function Home({ lang }: { lang: Lang }) {
  const t = COPY[lang], zh = lang === 'zh'
  const all = await dailyIssues(), pictures = photoMap(all)
  const issues = zh ? all.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! })) : all
  const [latest, ...older] = issues
  const day = (date: string) => dateText(date, lang, { month: 'short', day: 'numeric' })

  return (
    <>
      <Header lang={lang} twin={home(zh ? 'en' : 'zh')} />
      <main id="main" className="home">
        <section className="pitch" aria-labelledby="pitch-h">
          <div><h1 id="pitch-h">{t.title}</h1><p>{t.deck}</p></div>
          <SubscribeForm lang={lang} id="join-top" />
        </section>

        {latest && <Lead lang={lang} issue={latest} pictured={pictures.get(latest.slug)!} />}

        {older.length > 0 && (
          <section className="part" aria-labelledby="recent-h">
            <div className="part-head"><h2 id="recent-h">{t.front.briefs}</h2><a className="more" href={at(lang, '/issues')}>{t.home.all}</a></div>
            <ol className="recent">
              {older.slice(0, RECENT).map(i => {
                const p = pictures.get(i.slug)!
                return (
                  <li key={i.slug}><a href={at(lang, `/issues/${i.slug}`)}>
                    <Photo photo={p.photo} lang={lang} sizes="(max-width: 860px) 120px, 360px" />
                    <span className="recent-text"><span className="topic">{topicName(p.topic, lang)}</span><strong><Phrases text={i.subject} lang={lang} /></strong><span className="recent-say">{opening(i.body) ?? ''}</span><time dateTime={i.date}>{day(i.date)}</time></span>
                  </a></li>
                )
              })}
            </ol>
          </section>
        )}

        {zh
          ? <section className="part" id="long"><a className="more" href="/issues?show=long" hrefLang="en">{t.long.body}</a></section>
          : (
            <section className="part part--side" id="long" aria-labelledby="long-h">
              <div className="part-head"><h2 id="long-h">{t.long.title}</h2><p>{t.long.body}</p></div>
              <ol className="pieces">{ARTICLES.map(a => <li key={a.slug}><a href={`/issues/${a.slug}`}><strong>{a.title}</strong><time dateTime={isoDate(a.date)}>{day(isoDate(a.date))}</time></a></li>)}</ol>
            </section>
          )}

        <Who lang={lang} />

        <section className="close" id="subscribe" aria-labelledby="close-h">
          <div><h2 id="close-h">{t.sub.title}</h2><p>{t.sub.body}</p></div>
          <SubscribeForm lang={lang} id="join-end" latest={latest ? { href: at(lang, `/issues/${latest.slug}`), title: latest.subject } : { href: `/issues/${ARTICLES[0].slug}`, title: ARTICLES[0].title }} />
        </section>
      </main>
      <Footer lang={lang} />
    </>
  )
}
