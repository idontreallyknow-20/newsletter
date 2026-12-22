import { ARTICLES } from '@/lib/articles'
import type { DailyIssue } from '@/lib/archive'
import { isoDate } from '@/lib/copy'
import { covers } from '@/lib/covers'
import { parseIssue, plain } from '@/lib/frontpage'

/** The picture of everything published. Always read from the English, so an issue looks the same in both languages. */
export const coverMap = (daily: Pick<DailyIssue, 'slug' | 'date' | 'subject' | 'body'>[]) => covers(
  daily.map(i => ({ slug: i.slug, date: i.date, title: i.subject, lead: plain(parseIssue(i.body).intro[0] ?? '') })),
  ARTICLES.map(a => ({ slug: a.slug, date: isoDate(a.date), title: a.title, lead: a.summary })),
)
