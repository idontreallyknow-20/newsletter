import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sentEmails } from '@/lib/schema'

// Daily issues readers can see: the ones that went out on a date. Test sends and
// one-off emails have no issue date, so they never reach the site.

export interface DailyIssue {
  date: string // YYYY-MM-DD, Toronto
  slug: string
  subject: string
  subjectZh: string | null
  hasZh: boolean
  body: string
  bodyZh: string | null
  previewText: string | null
  previewTextZh: string | null
}

const published = and(isNotNull(sentEmails.issueDate), isNotNull(sentEmails.slug), inArray(sentEmails.status, ['sent', 'partial']))

/** Straight quotes in the draft become printed ones. The words stay as they were. */
export const printed = (s: string) => s.replace(/(\p{L}|\d)'(?=\p{L}|\s|[.,;:!?)]|$)/gu, '$1’').replace(/(^|[\s([])'/g, '$1‘').replace(/(^|[\s([“‘—])"(?=\S)/g, '$1“').replace(/"/g, '”')

type Row = typeof sentEmails.$inferSelect
function toIssue(r: Row): DailyIssue {
  return {
    date: r.issueDate!, slug: r.slug!, subject: printed(r.subject), subjectZh: r.subjectZh,
    hasZh: Boolean(r.subjectZh && r.bodyMarkdownZh), body: printed(r.bodyMarkdown ?? ''), bodyZh: r.bodyMarkdownZh,
    previewText: r.previewText, previewTextZh: r.previewTextZh,
  }
}

/** A build has no promise of a database (or of today's columns). A running site keeps its last good page instead. */
async function orEmptyAtBuild<T>(run: () => Promise<T>, empty: T): Promise<T> {
  try { return await run() } catch (e) {
    if (process.env.NEXT_PHASE === 'phase-production-build') return empty
    throw e
  }
}

/** Every daily issue, newest first. */
export async function dailyIssues(): Promise<DailyIssue[]> {
  return orEmptyAtBuild(async () => (await db.select().from(sentEmails).where(published).orderBy(desc(sentEmails.issueDate))).map(toIssue), [])
}

export async function dailyIssue(slug: string): Promise<(DailyIssue & { sentAt: Date; bodyHtml: string | null }) | null> {
  return orEmptyAtBuild(async () => {
    const [r] = await db.select().from(sentEmails).where(and(eq(sentEmails.slug, slug), published)).limit(1)
    return r ? { ...toIssue(r), sentAt: r.sentAt, bodyHtml: r.bodyHtml } : null
  }, null)
}
