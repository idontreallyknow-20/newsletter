import type { DailyIssue } from '@/lib/archive'
import type { Lang } from '@/lib/copy'

/** The first lines of an issue, cut at a word, for search results and share cards. */
export function describe(issue: DailyIssue, lang: Lang): string {
  const own = lang === 'zh' ? issue.previewTextZh : issue.previewText
  if (own) return own
  const first = (lang === 'zh' ? issue.bodyZh ?? '' : issue.body).split(/\n{2,}/)[0].replace(/\*\*/g, '')
  const max = lang === 'zh' ? 78 : 155
  if (first.length <= max) return first
  return lang === 'zh' ? `${first.slice(0, max)}…` : `${first.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…`
}
