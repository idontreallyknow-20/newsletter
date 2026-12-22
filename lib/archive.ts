import { and, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sentEmails } from '@/lib/schema'
import { writer, type Writer } from '@/lib/byline'
import { printed, relabelled } from '@/lib/printed'
import { corrected, published } from '@/lib/site-copy'

// Daily issues readers can see: the ones that went out on a date. Test sends and
// one-off emails have no issue date, so they never reach the site. An issue still
// going out counts: its first readers already have the link.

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
  writtenBy: Writer
  writtenByZh: Writer
}

// Text pasted from a document can carry control characters, which break the feed for every reader app.
const visible = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const clean = (s: string) => printed(visible(s))
const text = (s: string, by: Writer) => (by === 'ai' ? relabelled(clean(s)) : clean(s))
type Row = Pick<typeof sentEmails.$inferSelect, 'issueDate' | 'slug' | 'subject' | 'subjectZh' | 'bodyMarkdown' | 'bodyMarkdownZh' | 'previewText' | 'previewTextZh' | 'writtenBy' | 'writtenByZh' | 'sentAt' | 'bodyHtml' | 'siteCopy'>
function toIssue(r: Row): DailyIssue {
  return {
    date: r.issueDate!, slug: r.slug!, subject: clean(r.subject), subjectZh: r.subjectZh && clean(r.subjectZh),
    hasZh: Boolean(r.subjectZh && r.bodyMarkdownZh), body: text(r.bodyMarkdown ?? '', writer(r.writtenBy)), bodyZh: r.bodyMarkdownZh && text(r.bodyMarkdownZh, writer(r.writtenByZh)),
    previewText: r.previewText && visible(r.previewText), previewTextZh: r.previewTextZh && visible(r.previewTextZh),
    writtenBy: writer(r.writtenBy), writtenByZh: writer(r.writtenByZh),
  }
}

/** Newest first, or the one with this slug. */
async function rows(slug?: string): Promise<Row[]> {
  try {
    return (await db.select().from(sentEmails).where(slug === undefined ? published : and(eq(sentEmails.slug, slug), published)).orderBy(desc(sentEmails.issueDate))).map(corrected)
  } catch (e) {
    if (codeOf(e) !== '42703') throw e
    return before(slug)
  }
}
const codeOf = (e: unknown) => { const x = e as { code?: string; cause?: { code?: string } } | null; return x?.code ?? x?.cause?.code }

/**
 * The same, from a database that has not had this version's columns added yet.
 * The build of a deploy reads the live database before the new code has ever
 * run there, and "no such column" must not turn the archive into an empty one.
 * to_jsonb() reads a column that may or may not be there yet.
 */
async function before(slug?: string): Promise<Row[]> {
  const zh = (c: string) => sql.raw(`CASE WHEN to_jsonb(e) ? 'body_markdown_zh' THEN to_jsonb(e) ->> '${c}_zh' ELSE z.${c} END`)
  const { rows } = await db.execute(sql`
    SELECT e.issue_date::text AS "issueDate", e.slug, e.subject, e.preview_text AS "previewText", e.body_markdown AS "bodyMarkdown", e.body_html AS "bodyHtml", e.sent_at AS "sentAt",
      to_jsonb(e) ->> 'written_by' AS "writtenBy", to_jsonb(e) ->> 'written_by_zh' AS "writtenByZh",
      ${zh('subject')} AS "subjectZh", ${zh('preview_text')} AS "previewTextZh", ${zh('body_markdown')} AS "bodyMarkdownZh"
    FROM sent_emails e LEFT JOIN LATERAL (
      SELECT d.subject, d.preview_text, d.body_markdown FROM drafts d WHERE d.issue_date = e.issue_date AND d.language = 'zh' AND d.body_markdown IS NOT NULL ORDER BY d.updated_at DESC LIMIT 1
    ) z ON true
    WHERE e.issue_date IS NOT NULL AND e.slug IS NOT NULL AND e.status IN ('sending', 'sent', 'partial') ${slug === undefined ? sql`` : sql`AND e.slug = ${slug}`}
    ORDER BY e.issue_date DESC`)
  return (rows as unknown as Omit<Row, 'siteCopy'>[]).map(r => ({ ...r, sentAt: new Date(r.sentAt), siteCopy: null }))
}

/** A build has no promise of a database. A running site keeps its last good page instead. */
async function orEmptyAtBuild<T>(run: () => Promise<T>, empty: T): Promise<T> {
  try { return await run() } catch (e) {
    if (process.env.NEXT_PHASE === 'phase-production-build') return empty
    throw e
  }
}

/** Every daily issue, newest first. */
export async function dailyIssues(): Promise<DailyIssue[]> {
  return orEmptyAtBuild(async () => (await rows()).map(toIssue), [])
}

export async function dailyIssue(slug: string): Promise<(DailyIssue & { sentAt: Date; bodyHtml: string | null }) | null> {
  return orEmptyAtBuild(async () => {
    const [r] = await rows(slug)
    return r ? { ...toIssue(r), sentAt: r.sentAt, bodyHtml: r.bodyHtml } : null
  }, null)
}
