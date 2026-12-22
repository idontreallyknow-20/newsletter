import { ARTICLES } from '@/lib/articles'
import { dailyIssues, type DailyIssue } from '@/lib/archive'
import { COPY, at, dateText, type Lang } from '@/lib/copy'
import { coverMap } from '@/lib/cover-map'
import { wordsIn } from '@/lib/frontpage'
import Archive, { type Entry } from './Archive'
import { dailyEntry, longEntry } from './entry'
import Cut from './Cut'
import Footer from './Footer'
import Header from './Header'
import SkyClock from './SkyClock'
import SubscribeForm from './SubscribeForm'

const other = (lang: Lang, path: string) => at(lang === 'zh' ? 'en' : 'zh', path)
const inLang = (lang: Lang, all: DailyIssue[]) => (lang === 'zh' ? all.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! })) : all)

export async function ArchivePage({ lang }: { lang: Lang }) {
  const t = COPY[lang].archive
  const all = await dailyIssues(), art = coverMap(all)
  const entries: Entry[] = [
    ...inLang(lang, all).map(i => dailyEntry(lang, i, art)),
    ...ARTICLES.map(a => longEntry(lang, a, art)),
  ].sort((a, b) => b.date.localeCompare(a.date))
  return (
    <>
      <Header lang={lang} here="archive" twin={other(lang, '/issues')} />
      <main id="main" className="page page--arch"><div className="arch-top"><h1 className="page-h">{t.title}</h1>{t.onlyEn && <p id="english" className="page-p only-en">{t.onlyEn}</p>}</div><Archive lang={lang} entries={entries} clock={<SkyClock lang={lang} />} /></main>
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
        <div>
          <p className="page-p">{ok ? (state === 'confirm' ? t.form.confirmBody : t.form.okBody) : t.sub.body}</p>
          {state === 'bad' && <p className="field-error" role="alert">{t.form.bad}</p>}
          {state === 'fail' && <p className="field-error" role="alert">{t.form.failPage}</p>}
          {ok ? <p><a className="btn btn--sun" href={at(lang, '/issues')}>{t.nav.archive}</a></p> : <SubscribeForm lang={lang} id="join-page" />}
        </div>
        <Cut of="door" />
      </main>
      <Footer lang={lang} />
    </>
  )
}
