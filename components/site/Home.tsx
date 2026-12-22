import { dailyIssues } from '@/lib/archive'
import { COPY, at, torontoDate, type Lang } from '@/lib/copy'
import { localMinutes, sunriseMinutes } from '@/lib/sun'
import { ARTICLES } from '@/lib/articles'
import Editions from './Editions'
import Footer from './Footer'
import FrontPage from './FrontPage'
import Header from './Header'
import LongReads from './LongReads'
import Run from './Run'
import SubscribeForm from './SubscribeForm'
import Sunrise, { type Moment } from './Sunrise'
import Who from './Who'

function Mark({ className }: { className: string }) {
  return <span className={`mark ${className}`} aria-hidden="true"><span>Daily<span className="dot" /></span><span>Brief</span></span>
}

export default async function Home({ lang }: { lang: Lang }) {
  const t = COPY[lang]
  const all = await dailyIssues()
  const issues = lang === 'zh' ? all.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! })) : all
  const latest = issues[0]
  const href = latest ? at(lang, `/issues/${latest.slug}`) : `/issues/${ARTICLES[0].slug}`
  const day = latest?.date ?? torontoDate()
  const sunrise = sunriseMinutes(day)
  const moments: Moment[] = [
    { at: 161, text: t.clock.start }, // The cron in vercel.json stores the draft and emails the preview at 09:00 UTC.
    { at: localMinutes(day, 540), text: t.clock.preview }, { at: 420, text: t.clock.out }, { at: sunrise, text: t.clock.sunrise },
  ].sort((a, b) => a.at - b.at)

  return (
    <>
      <Header lang={lang} front />
      <main id="main">
        <Sunrise moments={moments} sunrise={sunrise}>
          <div className="sun-stage">
            <span className="sun-edge" />
            <div className="sun-still" aria-hidden="true" />
            <noscript><style>{`.sun-still{background-image:var(--dawn)}`}</style></noscript>
            <canvas className="sun-canvas" aria-hidden="true" />
            <Mark className="mark-night" />
            <Mark className="mark-day" />
            <div className="sun-words">
              <div className="sun-title" data-flip="night">
                <h1><span className="sr">Daily Brief. </span>{t.title}</h1>
                <p>{t.deck}</p>
              </div>
              <div className="sun-form"><SubscribeForm lang={lang} id="join-top" latest={href} /></div>
            </div>
            <div className="sun-ground">
              <p className="sun-clock" aria-hidden="true"><b>2:41</b> <i>AM</i></p>
              <p className="sun-says">{moments[0].text}</p>
              <a className="sun-skip" href="#today">{latest && latest.date === torontoDate() ? t.toIssue : t.toLatest}</a>
            </div>
          </div>
        </Sunrise>
        <FrontPage lang={lang} issues={issues} />
        <Run lang={lang} issues={all} />
        <LongReads lang={lang} />
        {all.some(i => i.hasZh) && <Editions lang={lang} issue={all.find(i => i.hasZh)!} />}
        <Who lang={lang} />
        <section className="close" id="subscribe" aria-labelledby="close-h">
          <picture className="close-sky" aria-hidden="true">
            <source media="(max-aspect-ratio: 3/4)" srcSet="/sky/night-tall.webp" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/sky/night-wide.webp" alt="" width={1440} height={900} loading="lazy" decoding="async" />
          </picture>
          <div className="close-in">
            <h2 id="close-h">{t.close.title}</h2>
            <p>{t.close.body}</p>
            <SubscribeForm lang={lang} id="join-end" latest={href} />
          </div>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  )
}
