import { Fragment } from 'react'
import type { DailyIssue } from '@/lib/archive'
import { COPY, at, dateText, type Lang } from '@/lib/copy'
import { frontPage } from '@/lib/frontpage'
import { ARTICLES } from '@/lib/articles'
import Press from './Press'

/** What the model typed, as it was typed: hashes, asterisks and all. */
function Raw({ children, turn, x, y }: { children: string; turn: number; x: number; y: number }) {
  return <div className="raw" aria-hidden="true" style={{ ['--turn' as string]: `${turn}deg`, ['--x' as string]: `${x}px`, ['--y' as string]: `${y}px` }}>{children}</div>
}
const short = { month: 'short', day: 'numeric' } as const

/** Marks the figure inside the sentence it came from. */
function Lit({ text, figure }: { text: string; figure: string }) {
  const i = text.indexOf(figure)
  return i < 0 ? <>{text}</> : <>{text.slice(0, i)}<b>{figure}</b>{text.slice(i + figure.length)}</>
}

export default function FrontPage({ lang, issues }: { lang: Lang; issues: DailyIssue[] }) {
  const t = COPY[lang].front
  const page = frontPage(issues)
  if (!page) {
    const a = ARTICLES[0]
    return (
      <section className="front" id="today" aria-labelledby="lead-h">
        <div className="sheet"><article className="p-lead"><p className="when">{t.noDaily}</p><h2 id="lead-h"><a href={`/issues/${a.slug}`}>{a.title}</a></h2><p className="p-intro">{a.intro}</p><a className="more" href={`/issues/${a.slug}`}>{t.read}</a></article></div>
      </section>
    )
  }
  const { lead, numbers, quote, words, briefs, takeaway } = page
  const link = (slug: string) => at(lang, `/issues/${slug}`)
  const [intro, ...blocks] = lead.body.split(/\n{2,}/)
  const rawEnd = lead.body.split(/\n{2,}/).slice(-2).join('\n\n')
  const [big, ...rest] = numbers
  const [amount, unit] = (big?.figure ?? '').split(/ (?=million|billion|trillion)/)

  return (
    <Press id="today" label={lead.subject}>
      <div className="sheet">
        <p className="folio"><span>{dateText(lead.date, lang)}</span><span>{t.kicker}</span></p>
        <article className="p-lead cell">
          <div className="slot"><Raw turn={-3.2} x={-18} y={26}>{`subject: ${lead.subject}`}</Raw><h2 id="lead-h"><a href={link(lead.slug)}>{lead.subject}</a></h2></div>
          <div className="slot"><Raw turn={2.2} x={46} y={18}>{intro}</Raw><p className="p-intro">{lead.intro}</p></div>
          {lead.sections.length > 0 && (
            <div className="slot">
              <Raw turn={-1.8} x={-24} y={34}>{blocks.slice(0, 6).join('\n\n')}</Raw>
              <div className="p-cols">
                {lead.sections.slice(0, 2).map(s => <Fragment key={s.heading}><h3>{s.heading}</h3>{s.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</Fragment>)}
              </div>
            </div>
          )}
          <a className="more" href={link(lead.slug)}>{t.read}</a>
        </article>

        {big && (
          <section className="p-number cell" aria-label={t.numbers}>
            <Raw turn={5} x={30} y={30}>{big.text}</Raw>
            <p className="huge" style={{ ['--n' as string]: amount.replace(/[\u4e00-\u9fff]/g, 'xx').length }}>{amount}{unit && <span>{unit}</span>}</p>
            <p className="p-line">{big.text} <a href={link(big.slug)}>{dateText(big.date, lang, short)}</a></p>
          </section>
        )}
        {takeaway.length > 0 && (
          <section className="p-watch cell" aria-labelledby="watch-h">
            <Raw turn={-4} x={-40} y={36}>{rawEnd}</Raw>
            <h3 id="watch-h">{t.watch}</h3>
            <p>{takeaway.slice(0, 3).join(lang === 'zh' ? '' : ' ')}</p>
          </section>
        )}
        {quote && (
          <figure className="p-quote cell">
            <Raw turn={-2.5} x={-30} y={24}>{quote.source}</Raw>
            <blockquote>“{quote.quote}”</blockquote>
            <figcaption>{quote.source} <a href={link(quote.slug)}>{dateText(quote.date, lang, short)}</a></figcaption>
          </figure>
        )}
        {rest.length > 0 && (
          <ul className="p-figures cell" aria-label={t.numbers}>
            {rest.map((n, i) => (
              <li key={n.slug}>
                <Raw turn={[3, -5, 2.5][i % 3]} x={[-20, 24, -10][i % 3]} y={20 + i * 14}>{n.text}</Raw>
                <span className="fig">{n.figure}</span><p><Lit text={n.text} figure={n.figure} /> <a href={link(n.slug)}>{dateText(n.date, lang, short)}</a></p>
              </li>
            ))}
          </ul>
        )}
        {briefs.length > 0 && (
          <section className="p-briefs cell" aria-labelledby="briefs-h">
            <h3 id="briefs-h">{t.briefs}</h3>
            <ol>
              {briefs.map((b, i) => (
                <li key={b.slug}>
                  <Raw turn={[2, -3, 4, -2, 3, -4][i % 6]} x={[10, -24, 30, -12, 20, -30][i % 6]} y={14 + (i % 3) * 14}>{`## ${b.subject}\n\n${b.text}`}</Raw>
                  <a href={link(b.slug)}><span className="when">{dateText(b.date, lang, { weekday: 'short', ...short })}</span><strong>{b.subject}</strong></a><p>{b.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
        {words.length > 0 && (
          <section className="p-words cell" aria-labelledby="words-h">
            <h3 id="words-h">{t.words}</h3>
            <dl>{words.slice(0, 4).map(w => <div key={w.term}><dt>{w.term}</dt><dd>{w.meaning}</dd></div>)}</dl>
            <a className="more" href={at(lang, '/words')}>{t.allWords}</a>
          </section>
        )}
      </div>
    </Press>
  )
}
