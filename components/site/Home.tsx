import { dailyIssues } from '@/lib/archive'
import { COPY, SKY, at, dateText, torontoDate, type Lang } from '@/lib/copy'
import { coverMap } from '@/lib/cover-map'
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

/** The name in English, the promise in Chinese. Either way the sun ends up as the full stop. */
function Mark({ lang, className }: { lang: Lang; className: string }) {
  return lang === 'zh'
    ? <span className={`mark ${className}`} aria-hidden="true"><span>每天早上</span><span>7点<span className="dot" /></span></span>
    : <span className={`mark ${className}`} aria-hidden="true"><span>Daily<span className="dot" /></span><span>Brief</span></span>
}

export default async function Home({ lang }: { lang: Lang }) {
  const t = COPY[lang]
  const all = await dailyIssues()
  const issues = lang === 'zh' ? all.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! })) : all
  const latest = issues[0]
  const href = latest ? at(lang, `/issues/${latest.slug}`) : `/issues/${ARTICLES[0].slug}`
  const first = { href, title: latest?.subject ?? ARTICLES[0].title }
  const day = latest?.date ?? torontoDate()
  const sunrise = sunriseMinutes(day)
  const moments: Moment[] = [
    { at: 161, text: t.clock.start }, // The cron in vercel.json stores the draft and emails the preview at 09:00 UTC.
    { at: localMinutes(day, 540), text: t.clock.preview }, { at: 420, text: t.clock.out }, { at: sunrise, text: t.clock.sunrise },
    ...(sunrise > 430 ? [{ at: 425, text: SKY[lang].landed(`${Math.floor(sunrise / 60)}:${String(Math.round(sunrise) % 60).padStart(2, '0')}`) }] : []),
  ].sort((a, b) => a.at - b.at)

  return (
    <>
      <Header lang={lang} front />
      <main id="main">
        <Sunrise moments={moments} sunrise={sunrise}>
          <div className="sun-stage">
            <span className="sun-edge" />
            <div className="sun-still" aria-hidden="true" />
            <noscript><style>{`.sun-still{background-image:var(--dawn)}.sun-clock{visibility:visible!important}`}</style></noscript>
            <canvas className="sun-canvas" aria-hidden="true" />
            <canvas className="sun-cast" aria-hidden="true" />
            <Mark lang={lang} className="mark-night" />
            <Mark lang={lang} className="mark-day" />
            <div className="sun-words">
              <div className="sun-title" data-flip="night">
                {lang === 'zh' ? <h1><span className="sr">Daily Brief：每天早上7点，</span>把经济和AI讲清楚</h1> : <h1><span className="sr">Daily Brief. </span>{t.title}</h1>}
                <p><span>{t.deck}</span></p>
              </div>
              <div className="sun-form"><SubscribeForm lang={lang} id="join-top" latest={first} /></div>
            </div>
            <div className="sun-ground">
              <p className="sun-clock" aria-hidden="true"><b>7:00</b> <i>AM</i></p>
              {/* The still picture is of 7:00, so that is what it says until the live one starts at 2:41. */}
              <p className="sun-says">{t.clock.out}</p>
              <button className="sun-play" type="button">{t.clock.play}</button>
              <a className="sun-skip" href="#today"><span>{latest && latest.date === torontoDate() ? t.toIssue : t.toLatest}{latest && <time dateTime={latest.date}>{dateText(latest.date, lang, { month: 'long', day: 'numeric' })}</time>}</span> <strong>{latest?.subject ?? ARTICLES[0].title}</strong></a>
            </div>
          </div>
        </Sunrise>
        <FrontPage lang={lang} issues={issues} cover={coverMap(all).get(latest?.slug ?? ARTICLES[0].slug)} />
        <Run lang={lang} issues={all} lead={latest?.slug} />
        <LongReads lang={lang} />
        {all.some(i => i.hasZh) && <Editions lang={lang} issue={all.find(i => i.hasZh)!} />}
        <Who lang={lang} />
        <section className="close" id="subscribe" aria-labelledby="close-h">
          <picture className="close-sky">
            <source media="(max-aspect-ratio: 3/4)" srcSet="/sky/night-tall.webp" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/sky/night-wide.webp" alt="" width={1440} height={900} loading="lazy" decoding="async" />
          </picture>
          <div className="close-in">
            <h2 id="close-h">{t.close.title}</h2>
            <SubscribeForm lang={lang} id="join-end" latest={first} />
          </div>
        </section>
      </main>
      <Footer lang={lang} />
    </>
  )
}
