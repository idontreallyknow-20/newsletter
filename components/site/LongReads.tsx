import { ARTICLES, type Article } from '@/lib/articles'
import { coverMap } from '@/lib/cover-map'
import { COPY, SKY, dateText, isoDate, type Lang } from '@/lib/copy'
import { longCaption } from '@/lib/figures'
import Art from './art/Art'

/** The one number each piece starts from, taken from its own chart. */
export function headline(a: Article): { value: string; label: string; short: string } {
  const d = a.figure.data.at(-1)!, first = a.figure.data[0]
  const thousands = (v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(2)} million` : `$${v},000`)
  const show = (v: number) => a.figure.unit === '%' ? `${v}%` : a.figure.unit === 'USD' ? (v < 1 ? `${Math.round(v * 100)}¢` : `$${v}`) : a.figure.unit?.startsWith('CAD') ? thousands(v) : String(v)
  // For a chart that compares, the point is the first bar. For one that runs over time, it is the last.
  const pick = a.figure.kind === 'bars' && a.figure.unit === '%' ? first : d
  return { value: show(pick.value), short: longCaption(a.slug) ?? a.figure.title.split(',')[0], label: `${a.figure.title}${a.figure.kind === 'stat' ? '' : `, ${pick.label}`}` }
}

/** The newest long read in full size, the rest as a list. They exist in English only, so the Chinese page gives them one line. */
export default function LongReads({ lang }: { lang: Lang }) {
  const t = COPY[lang].long, s = SKY[lang]
  const day = (a: Article) => dateText(isoDate(a.date), 'en', { month: 'short', day: 'numeric' })
  if (lang === 'zh') return <section className="long long--one" id="long"><a href="/issues?show=long" hrefLang="en">{s.english}</a></section>
  const [a, ...rest] = ARTICLES, h = headline(a), art = coverMap([])
  return (
    <section className="long" id="long" aria-labelledby="long-h">
      <div className="long-head"><h2 id="long-h">{t.title}</h2><p>{t.body}</p></div>
      <div className="long-two">
        <a className="long-top" href={`/issues/${a.slug}`}>
          <span className="long-n" aria-hidden="true">{h.value}</span>
          <span className="long-l">{h.label}</span>
          <strong>{a.title}</strong>
          <span className="long-t">{a.summary}</span>
        </a>
        <div>
          <h3>{s.others}</h3>
          <ol className="long-list">{rest.map(r => { const cover = art.get(r.slug); return <li key={r.slug}><a href={`/issues/${r.slug}`}><span className="long-pic" aria-hidden="true">{cover && <Art cover={cover} />}</span><strong>{r.title}</strong><span className="long-day">{day(r)}</span></a></li> })}</ol>
        </div>
      </div>
    </section>
  )
}
