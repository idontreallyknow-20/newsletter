// Who wrote an issue. The page, the email and the search engines all say it,
// so it is kept with the text from the first save. No record is shown as AI:
// every issue from before this was kept was drafted that way.
import type { Draft } from '@/lib/schema'

export type Writer = 'owner' | 'ai'
export const writer = (value: unknown): Writer => value === 'owner' ? 'owner' : 'ai'

/** AI drafts are the fallback for a morning nobody wrote. On unless switched off. */
export const aiDrafts = (s: { ai_drafts?: string }): boolean => s.ai_drafts !== 'false'

/** Spaces and empty lines are not a draft. A blank body counts as empty everywhere. */
export const hasText = (body: string | null | undefined): body is string => !!body?.trim()

/** AI drafts up to December 21, 2026 were written as "I". They say at the end whose "I" it is. Words inside quotation marks are somebody else's. */
export const speaksAsI = (date: string, body: string): boolean => date <= '2026-12-21' && /\bI\b(?!\.)|我(?!们|国|省)/.test(body.replace(/“[^”]*”|"[^"]*"/g, ''))

/** Which byline an edition carries, as a key of the site's copy. The two editions can have different writers. */
export function byline(issue: { writtenBy: Writer; writtenByZh: Writer }, lang: 'en' | 'zh'): 'by' | 'byLong' | 'byTranslated' | 'byChinese' {
  if (lang === 'en' || issue.writtenBy === issue.writtenByZh) return issue.writtenBy === 'ai' ? 'by' : 'byLong'
  return issue.writtenBy === 'ai' ? 'byChinese' : 'byTranslated'
}

const lines = (s: string) => new Set(s.split(/[.!?。！？\n]+/).map(x => x.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase()).filter(x => x.length > 5))

/** Is the second text the first one with changes, or a different story? Half the sentences in common is the line. */
export function sameStory(a: string, b: string): boolean {
  if (a.trim() === b.trim()) return true
  const x = lines(a), y = lines(b)
  let shared = 0
  x.forEach(line => { if (y.has(line)) shared++ })
  return shared > 0 && shared / Math.min(x.size, y.size) >= 0.5
}

type Chinese = Pick<Draft, 'bodyMarkdown' | 'writtenBy' | 'madeFor'>

/**
 * The Chinese draft that goes out with this English one. A translation of a
 * story that has since been replaced is not it: Chinese readers would get a
 * different issue. What the owner wrote in Chinese always counts.
 */
export function usable<T extends Chinese>(zh: T | null | undefined, enBody: string | null | undefined): T | null {
  if (!zh || !hasText(zh.bodyMarkdown)) return null
  return zh.writtenBy === 'owner' || !zh.madeFor || !hasText(enBody) || sameStory(zh.madeFor, enBody) ? zh : null
}
