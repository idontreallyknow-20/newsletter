// Who wrote an issue. The page, the email and the search engines all say it,
// so it is kept with the text from the first save. No record means AI: every
// issue from before this was kept was drafted that way.
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { drafts, type Draft } from '@/lib/schema'

export type Writer = 'owner' | 'ai'
export const writer = (value: unknown): Writer => value === 'owner' ? 'owner' : 'ai'

/** AI drafts are the fallback for a morning nobody wrote. On unless switched off. */
export const aiDrafts = (s: { ai_drafts?: string }): boolean => s.ai_drafts !== 'false'

/** The Chinese draft that belongs with this English one. One left over from a story that was replaced is not it. */
export const usable = (zh: Draft | undefined): Draft | null => zh?.bodyMarkdown && !zh.skippedAt ? zh : null

/** Something the owner wrote for this day. An automatic draft must never replace it. */
export async function ownersDraft(issueDate: string): Promise<boolean> {
  const [row] = await db.select({ by: drafts.writtenBy, body: drafts.bodyMarkdown }).from(drafts).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, 'en'))).limit(1)
  return !!row?.body && row.by === 'owner'
}
