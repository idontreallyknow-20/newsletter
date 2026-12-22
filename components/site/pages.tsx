import { ARTICLES } from '@/lib/articles'
import { dailyIssues, type DailyIssue } from '@/lib/archive'
import { COPY, at, dateText, isoDate, type Lang } from '@/lib/copy'
import { moonAtSeven } from '@/lib/moon'
import { sunriseMinutes } from '@/lib/sun'
import { issueFigure, parseIssue, plain, sentences, wordsIn } from '@/lib/frontpage'
import Archive, { type Entry } from './Archive'
import Footer from './Footer'
import Header from './Header'
import { headline } from './LongReads'
import SubscribeForm from './SubscribeForm'

const other = (lang: Lang, path: string) => at(lang === 'zh' ? 'en' : 'zh', path)
const inLang = (lang: Lang, all: DailyIssue[]) => (lang === 'zh' ? all.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! })) : all)

/** Minutes the sun had been up at 7:00 in Toronto. Below zero, it was still on its way. */
const sunUp = (date: string) => 420 - sunriseMinutes(date)

const moonUp = (date: string) => { const m = moonAtSeven(date); return m.altitude > 2 && m.lit > 0.02 ? m : null }

export async function ArchivePage({ lang }: { lang: Lang }) {
  const t = COPY[lang].archive
  const entries: Entry[] = [
    ...inLang(lang, await dailyIssues()).map((i): Entry => {
      const { intro, sections } = parseIssue(i.body)
      return { slug: i.slug, href: at(lang, `/issues/${i.slug}`), date: i.date, kind: 'daily', title: i.subject, figure: issueFigure(i), sun: sunUp(i.date), moon: moonUp(i.date), text: sentences(plain(intro.join(' ')))[0] ?? '', terms: `${sections.map(s => s.heading).join(' ')} ${wordsIn(i).map(w => w.term).join(' ')}` }
    }),
    ...ARTICLES.map((a): Entry => ({ slug: a.slug, href: `/issues/${a.slug}`, date: isoDate(a.date), kind: 'long', title: a.title, figure: headline(a).value, sun: sunUp(isoDate(a.date)), moon: moonUp(isoDate(a.date)), text: a.summary, terms: `${a.tag} ${a.sections.map(s => s.heading ?? '').join(' ')}`, lang: lang === 'zh' ? 'en' : undefined })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      <Header lang={lang} here="archive" twin={other(lang, '/issues')} />
      <main id="main" className="page"><h1 className="page-h">{t.title}</h1><p className="page-p">{t.body}</p><Archive lang={lang} entries={entries} /></main>
      <Footer lang={lang} />
    </>
  )
}

export async function WordsPage({ lang }: { lang: Lang }) {
  const t = COPY[lang].words
  const seen = new Set<string>()
  const words = inLang(lang, await dailyIssues()).flatMap(i => wordsIn(i).map(w => ({ ...w, title: i.subject })))
    .filter(w => { const k = w.term.toLowerCase(); return seen.has(k) ? false : (seen.add(k), true) })
    .sort((a, b) => a.term.localeCompare(b.term, lang === 'zh' ? 'zh-CN' : 'en'))
  return (
    <>
      <Header lang={lang} here="words" twin={other(lang, '/words')} />
      <main id="main" className="page">
        <h1 className="page-h">{t.title}</h1><p className="page-p">{t.body}</p>
        <dl className="gloss">
          {words.map(w => <div key={w.term}><dt>{w.term}</dt><dd><p>{w.meaning}</p><a href={at(lang, `/issues/${w.slug}`)}>{w.title}{COPY[lang].issue.comma}{dateText(w.date, lang, { month: 'short', day: 'numeric' })}</a></dd></div>)}
        </dl>
        {!words.length && <p>{COPY[lang].archive.none}</p>}
      </main>
      <Footer lang={lang} />
    </>
  )
}

export function SubscribePage({ lang, state }: { lang: Lang; state?: 'done' | 'confirm' | 'bad' | 'fail' }) {
  const t = COPY[lang]
  const ok = state === 'done' || state === 'confirm'
  return (
    <>
      <Header lang={lang} here="subscribe" twin={other(lang, '/subscribe')} />
      <main id="main" className="page page--join">
        <h1 className="page-h">{ok ? (state === 'confirm' ? t.form.confirmTitle : t.form.okTitle) : t.sub.title}</h1>
        <p className="page-p">{ok ? (state === 'confirm' ? t.form.confirmBody : t.form.okBody) : t.sub.body}</p>
        {state === 'bad' && <p className="field-error" role="alert">{t.form.bad}</p>}
        {state === 'fail' && <p className="field-error" role="alert">{t.form.failPage}</p>}
        {ok ? <p><a className="btn btn--sun" href={at(lang, '/issues')}>{t.nav.archive}</a></p> : <SubscribeForm lang={lang} id="join-page" />}
      </main>
      <Footer lang={lang} />
    </>
  )
}
