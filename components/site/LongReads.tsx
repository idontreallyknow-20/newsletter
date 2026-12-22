import { ARTICLES, type Article } from '@/lib/articles'
import { COPY, dateText, isoDate, type Lang } from '@/lib/copy'

/** The one number each piece starts from, taken from its own chart. */
export function headline(a: Article): { value: string; label: string } {
  const d = a.figure.data.at(-1)!, first = a.figure.data[0]
  const show = (v: number) => a.figure.unit === '%' ? `${v}%` : a.figure.unit === 'USD' ? (v < 1 ? `${Math.round(v * 100)}¢` : `$${v}`) : a.figure.unit?.startsWith('CAD') ? (v >= 1000 ? `$${(v / 1000).toFixed(2)}M` : `$${v}K`) : String(v)
  // For a chart that compares, the point is the first bar. For one that runs over time, it is the last.
  const pick = a.figure.kind === 'bars' && a.figure.unit === '%' ? first : d
  return { value: show(pick.value), label: `${a.figure.title}${a.figure.kind === 'stat' ? '' : `, ${pick.label}`}` }
}

export default function LongReads({ lang }: { lang: Lang }) {
  const t = COPY[lang].long
  return (
    <section className="long" id="long" aria-labelledby="long-h">
      <div className="long-head"><h2 id="long-h">{t.title}</h2><p>{t.body}</p></div>
      <ol className="long-list" lang="en-CA">
        {ARTICLES.map(a => {
          const h = headline(a)
          return (
            <li key={a.slug}>
              <a href={`/issues/${a.slug}`}>
                <span className="long-n" aria-hidden="true">{h.value}</span>
                <span className="long-t"><strong>{a.title}</strong><span>{h.value}: {h.label}</span></span>
                <span className="long-d">{dateText(isoDate(a.date), 'en', { month: 'short', day: 'numeric' })}<span>{parseInt(a.readTime)} {COPY.en.long.min}</span></span>
              </a>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
