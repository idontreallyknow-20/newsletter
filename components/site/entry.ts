import type { Article } from '@/lib/articles'
import type { DailyIssue } from '@/lib/archive'
import { at, isoDate, type Lang } from '@/lib/copy'
import type { Cover } from '@/lib/covers'
import { issueNumber, parseIssue, plain, sentences, wordsIn } from '@/lib/frontpage'
import type { Entry } from './Archive'
import { headline } from './LongReads'
import { skyOn } from './Sky'

/** What a sheet prints, for an issue already in the page's language. */
export function dailyEntry(lang: Lang, i: DailyIssue, art: Map<string, Cover>): Entry {
  const { intro, sections } = parseIssue(i.body), n = issueNumber(i)
  return { slug: i.slug, href: at(lang, `/issues/${i.slug}`), date: i.date, kind: 'daily', title: i.subject, figure: n?.figure ?? null, label: n?.label ?? null, cover: art.get(i.slug) ?? null, sky: skyOn(i.date), text: sentences(plain(intro.join(' ')))[0] ?? '', terms: `${sections.map(s => s.heading).join(' ')} ${wordsIn(i).map(w => w.term).join(' ')}` }
}

/** The same for a long read, which exists in English only. */
export function longEntry(lang: Lang, a: Article, art: Map<string, Cover>): Entry {
  return { slug: a.slug, href: `/issues/${a.slug}`, date: isoDate(a.date), kind: 'long', title: a.title, figure: headline(a).value, label: headline(a).short, cover: art.get(a.slug) ?? null, sky: skyOn(isoDate(a.date)), text: a.summary, terms: `${a.tag} ${a.sections.map(s => s.heading ?? '').join(' ')}`, lang: lang === 'zh' ? 'en' : undefined }
}
