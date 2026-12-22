import type { DailyIssue } from '@/lib/archive'
import { COPY, SKY, at, dateText, torontoDate, type Lang } from '@/lib/copy'
import { coverMap } from '@/lib/cover-map'
import { calendar, due } from '@/lib/run'
import { sendingDays } from '@/lib/sending-day'
import { localMinutes } from '@/lib/sun'
import Tilt from '../kit/Tilt'
import Countdown from './Countdown'
import Phrases from './Phrases'
import Art from './art/Art'

/** The last few weeks, edge to edge: every morning's picture, with the empty mornings left empty. `lead` is the issue already printed above. */
export default async function Run({ lang, issues, lead }: { lang: Lang; issues: DailyIssue[]; lead?: string }) {
  const t = COPY[lang].run, s = SKY[lang]
  const today = torontoDate(), hour = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  const dates = issues.map(i => i.date), sends = await sendingDays(), { next, over } = due(dates, today, hour, sends)
  const { days, missed } = calendar(dates, today, next, over, 5, sends), first = dates.at(-1) ?? today
  if (!days.length) return null
  const by = new Map(issues.map(i => [i.date, i])), art = coverMap(issues)
  const short = (d: string) => dateText(d, lang, { month: 'short', day: 'numeric' })
  return (
    <section className="run" aria-labelledby="run-h">
      <div className="run-head">
        <h2 id="run-h">{t.title}</h2>
        <p>{t.body(issues.length, missed, dateText(first, lang, { month: 'long', day: 'numeric', ...(first.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) }))}</p>
        <a className="btn btn--line" href={at(lang, '/issues')}>{t.all}</a>
      </div>
      <div className="week" aria-hidden="true">{days.slice(0, 7).map(d => <span key={d.date}>{dateText(d.date, lang, { weekday: 'short' })}</span>)}</div>
      <ol className="days">
        {days.map((d, i) => {
          const issue = by.get(d.date), zh = lang === 'zh' && issue?.hasZh
          const n = Number(d.date.slice(8)), long = dateText(d.date, lang, { weekday: 'long', month: 'long', day: 'numeric' })
          const when = <time dateTime={d.date}><span className="sr">{long}</span><span aria-hidden="true" className="day-n">{n}</span><span aria-hidden="true" className="day-long">{short(d.date)}</span></time>
          if (issue) {
            const cover = art.get(issue.slug), here = issue.slug === lead
            return (
              <li key={d.date} data-kind="issue" data-here={here || undefined}>
                <Tilt max={5}><a href={here ? '#today' : at(zh ? 'zh' : 'en', `/issues/${issue.slug}`)}>
                  {when}<span className="day-sky" aria-hidden="true">{cover && <Art cover={cover} />}</span><span className="day-title">{here ? s.above : <Phrases text={(zh ? issue.subjectZh : issue.subject) ?? ''} lang={lang} />}</span>
                </a></Tilt>
              </li>
            )
          }
          if (d.kind === 'next') return <li key={d.date} data-kind="next"><div className="day-empty">{when}<Countdown lang={lang} at={Date.parse(`${d.date}T00:00:00Z`) + (420 - localMinutes(d.date, 0)) * 60000} /><span><span className="js">{s.next}</span><span className="nojs">{t.next}</span></span></div></li>
          // On a phone a run of empty mornings is one thin strip, carried by its last day.
          let from = i
          while (days[from - 1]?.kind === 'missed') from--
          const last = d.kind === 'missed' && days[i + 1]?.kind !== 'missed'
          return (
            <li key={d.date} data-kind={d.kind} data-strip={last || undefined}>
              <div className="day-empty">{when}{d.kind === 'missed' && <span className="day-none">{s.none}</span>}{d.kind === 'today' && <span>{t.today}</span>}</div>
              {last && <p className="day-strip" aria-hidden="true"><span>{from < i ? s.span(short(days[from].date), short(d.date)) : short(d.date)}</span><span>{s.none}</span></p>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
