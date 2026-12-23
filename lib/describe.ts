import type { DailyIssue } from '@/lib/archive'
import type { Lang } from '@/lib/copy'
import { plain } from '@/lib/frontpage'
import { printed } from '@/lib/printed'

/** An issue may open with a heading. Its first words are the ones under it. */
const unheaded = (body: string) => body.replace(/^#.*$/gm, '').trim()
const letters = (s: string) => plain(s).replace(/\]\([^)]*$/, '').replace(/[^\p{L}\p{N}]/gu, '')

/** The summary someone wrote for an issue. The one made from its first lines is no summary: the page says those anyway. */
export function summary(issue: DailyIssue, lang: Lang): string | null {
  const own = lang === 'zh' ? issue.previewTextZh : issue.previewText, body = lang === 'zh' ? issue.bodyZh ?? '' : issue.body
  return own && !letters(unheaded(body)).startsWith(letters(printed(own))) ? printed(own) : null
}

/** The first lines of an issue, cut at a word, for search results and share cards. */
export function describe(issue: DailyIssue, lang: Lang): string {
  const own = summary(issue, lang)
  if (own) return own
  const first = plain(unheaded(lang === 'zh' ? issue.bodyZh ?? '' : issue.body).split(/\n{2,}/)[0])
  const max = lang === 'zh' ? 78 : 155
  if (first.length <= max) return first
  return lang === 'zh' ? `${first.slice(0, max)}…` : `${first.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…`
}
