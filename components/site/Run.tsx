import type { DailyIssue } from '@/lib/archive'
import { COPY, at, dateText, torontoDate, type Lang } from '@/lib/copy'
import { calendar } from '@/lib/run'
import Tilt from '../kit/Tilt'

/** The proof: every morning since the first issue, with the empty ones left empty. */
export default function Run({ lang, issues }: { lang: Lang; issues: DailyIssue[] }) {
  const t = COPY[lang].run
  const { months, missed } = calendar(issues.map(i => i.date), torontoDate())
  if (!months.length) return null
  const by = new Map(issues.map(i => [i.date, i]))
  const week = Array.from({ length: 7 }, (_, i) => dateText(`2026-11-0${i + 1}`, lang, { weekday: 'short' }))
  return (
    <section className="run" aria-labelledby="run-h">
      <div className="run-head">
        <h2 id="run-h">{t.title}</h2>
        <p>{t.body(issues.length, missed)}</p>
        <a className="btn btn--line" href={at(lang, '/issues')}>{t.all}</a>
      </div>
      {months.slice(0, 2).map(m => (
        <div className="month" key={m.key}>
          <h3>{dateText(`${m.key}-15`, lang, { month: 'long', year: 'numeric' })}</h3>
          <div className="week" aria-hidden="true">{week.map(d => <span key={d}>{d}</span>)}</div>
          <ol className="days">
            {m.days.map((d, i) => {
              const issue = by.get(d.date)
              const n = Number(d.date.slice(8))
              const zh = lang === 'zh' && issue?.hasZh
              return (
                <li key={d.date} data-kind={d.kind} style={i === 0 ? { ['--start' as string]: m.first + 1 } : undefined}>
                  {issue ? (
                    <Tilt max={7}><a href={at(zh ? 'zh' : 'en', `/issues/${issue.slug}`)}><time dateTime={d.date}><span className="sr">{dateText(d.date, lang, { weekday: 'long', month: 'long', day: 'numeric' })}: </span><span aria-hidden="true">{n}</span></time><span className="day-title">{zh ? issue.subjectZh : issue.subject}</span></a></Tilt>
                  ) : (
                    <span className="day-empty"><time dateTime={d.date}><span className="sr">{dateText(d.date, lang, { month: 'long', day: 'numeric' })}. </span><span aria-hidden="true">{n}</span></time>{d.kind === 'missed' ? <span>{t.missed}</span> : d.kind === 'today' ? <span>{t.today}</span> : null}</span>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      ))}
    </section>
  )
}
