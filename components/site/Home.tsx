import { dailyIssues, type DailyIssue } from '@/lib/archive'
import { ARTICLES } from '@/lib/articles'
import { COPY, at, dateText, home, isoDate, type Lang } from '@/lib/copy'
import { coverMap } from '@/lib/cover-map'
import { parseIssue, plain } from '@/lib/frontpage'
import { minutes } from '@/lib/reading'
import Footer from './Footer'
import Header from './Header'
import Phrases from './Phrases'
import SubscribeForm from './SubscribeForm'
import Who from './Who'
import Art from './art/Art'
import { opening } from './entry'

const RECENT = 6

/** The top of a real issue, cut off the way an email is in a preview pane. It shows a visitor what they would get. */
function Sample({ lang, issue }: { lang: Lang; issue: DailyIssue }) {
  const t = COPY[lang], { intro, sections } = parseIssue(issue.body), first = sections[0], href = at(lang, `/issues/${issue.slug}`)
  return (
    <article className="sample" aria-labelledby="sample-h">
      <p className="sample-top"><span>{t.front.kicker}</span><time dateTime={issue.date}>{dateText(issue.date, lang, { weekday: 'long', month: 'long', day: 'numeric' })}</time></p>
      <h2 id="sample-h"><a href={href}><Phrases text={issue.subject} lang={lang} /></a></h2>
      <p className="sample-intro">{plain(intro[0] ?? '')}</p>
      {first && <div className="sample-cut"><h3>{first.heading}</h3><p>{plain(first.paragraphs[0] ?? '')}</p></div>}
      <a className="more" href={href}>{t.front.read}<span>{t.issue.minutes(minutes(issue.body))}</span></a>
    </article>
  )
}

export default async function Home({ lang }: { lang: Lang }) {
  const t = COPY[lang], zh = lang === 'zh'
  const all = await dailyIssues(), art = coverMap(all)
  const issues = zh ? all.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! })) : all
  const [latest, ...older] = issues
  const day = (date: string) => dateText(date, lang, { month: 'short', day: 'numeric' })

  return (
    <>
      <Header lang={lang} twin={home(zh ? 'en' : 'zh')} />
      <main id="main" className="home">
        <section className="hero" aria-labelledby="hero-h">
          <div className="hero-in">
            <div className="hero-say">
              <h1 id="hero-h">{t.title}</h1>
              <p>{t.deck}</p>
              <SubscribeForm lang={lang} id="join-top" />
            </div>
            {latest && <Sample lang={lang} issue={latest} />}
          </div>
          <picture>
            <source media="(max-width: 640px)" srcSet="/sky/dawn-tall.webp" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hero-street" src="/sky/dawn-wide.webp" alt="" width={1389} height={868} decoding="async" />
          </picture>
        </section>

        {older.length > 0 && (
          <section className="part" aria-labelledby="recent-h">
            <div className="part-head"><h2 id="recent-h">{t.front.briefs}</h2><a className="more" href={at(lang, '/issues')}>{t.home.all}</a></div>
            <ol className="recent">
              {older.slice(0, RECENT).map(i => {
                const cover = art.get(i.slug)
                return (
                  <li key={i.slug}><a href={at(lang, `/issues/${i.slug}`)}>
                    <span className="recent-pic" aria-hidden="true">{cover && <Art cover={cover} />}</span>
                    <span className="recent-text"><time dateTime={i.date}>{day(i.date)}</time><strong><Phrases text={i.subject} lang={lang} /></strong><span>{opening(i.body) ?? ''}</span></span>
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
