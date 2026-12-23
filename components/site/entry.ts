import type { Article } from '@/lib/articles'
import type { DailyIssue } from '@/lib/archive'
import { at, isoDate, type Lang } from '@/lib/copy'
import type { Pictured } from '@/lib/photos'
import { issueNumber, parseIssue, plain, sentences, wordsIn } from '@/lib/frontpage'
import type { Entry } from './Archive'
import { headline } from './headline'

/** What a story is about, in its own words. Older issues were drafted in the first person, and out of place that reads as Joseph talking. */
export function opening(body: string): string | undefined {
  return sentences(plain(parseIssue(body).intro.join(' '))).find(s => !/\b(?:I|my|me)\b|我/.test(s))
}

/** What the archive prints, for an issue already in the page's language. */
export function dailyEntry(lang: Lang, i: DailyIssue, art: Map<string, Pictured>): Entry {
  const { sections } = parseIssue(i.body), n = issueNumber(i)
  return { slug: i.slug, href: at(lang, `/issues/${i.slug}`), date: i.date, kind: 'daily', title: i.subject, figure: n?.figure ?? null, pictured: art.get(i.slug)!, text: opening(i.body) ?? '', terms: `${sections.map(s => s.heading).join(' ')} ${wordsIn(i).map(w => w.term).join(' ')}` }
}

/** The same for a long read, which exists in English only. */
export function longEntry(lang: Lang, a: Article, art: Map<string, Pictured>): Entry {
  return { slug: a.slug, href: `/issues/${a.slug}`, date: isoDate(a.date), kind: 'long', title: a.title, figure: headline(a).value, pictured: art.get(a.slug)!, text: a.summary, terms: `${a.tag} ${a.sections.map(s => s.heading ?? '').join(' ')}`, lang: lang === 'zh' ? 'en' : undefined }
}
