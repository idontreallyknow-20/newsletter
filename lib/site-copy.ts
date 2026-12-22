// A sent issue can be put right on the site. What was mailed stays as it was in
// sent_emails, because that is what says who has which text, so a correction is
// kept beside it, one per edition, and only the archive reads it.
import { and, eq, inArray, isNotNull, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { hasText } from '@/lib/byline'
import { markdownToHtml } from '@/lib/markdown'
import { sentEmails, type SentEmail, type SiteEdition } from '@/lib/schema'

/** On the site: it has a day and an address, and it went out or is going out. */
export const published = and(isNotNull(sentEmails.issueDate), isNotNull(sentEmails.slug), inArray(sentEmails.status, ['sending', 'sent', 'partial']))
/** Nobody is known to have it, and some may: the request they were in was never answered. */
export const mayBeOut = and(eq(sentEmails.status, 'failed'), sql`EXISTS (SELECT 1 FROM deliveries d WHERE d.sent_email_id = ${sentEmails.id} AND d.batch_key IS NOT NULL)`)
export const isPublished = (e: Pick<SentEmail, 'issueDate' | 'slug' | 'status'>) => !!e.issueDate && !!e.slug && ['sending', 'sent', 'partial'].includes(e.status)

type Printed = Pick<SentEmail, 'subject' | 'previewText' | 'bodyMarkdown' | 'bodyHtml' | 'writtenBy' | 'subjectZh' | 'previewTextZh' | 'bodyMarkdownZh' | 'writtenByZh' | 'siteCopy'>
/** The issue as the site shows it. */
export function corrected<T extends Printed>(e: T): T {
  const { en, zh } = e.siteCopy ?? {}
  return { ...e, ...(en && { subject: en.subject, previewText: en.previewText, bodyMarkdown: en.bodyMarkdown, bodyHtml: markdownToHtml(en.bodyMarkdown), writtenBy: en.writtenBy }), ...(zh && { subjectZh: zh.subject, previewTextZh: zh.previewText, bodyMarkdownZh: zh.bodyMarkdown, writtenByZh: zh.writtenBy }) }
}

/** One edition as the site shows it. No text when the issue has none in that language. `at` is when it was last put right here. */
export function onSite(e: SentEmail, language: 'en' | 'zh') {
  const c = corrected(e), at = e.siteCopy?.[language]?.at ?? null
  return language === 'en' ? { subject: c.subject, previewText: c.previewText, bodyMarkdown: c.bodyMarkdown, writtenBy: c.writtenBy, at }
    : { subject: c.subjectZh, previewText: c.previewTextZh, bodyMarkdown: c.bodyMarkdownZh, writtenBy: c.writtenByZh, at }
}

export type Fixed = { ok: true; slug: string } | { ok: false; error: string; code: 'not_on_site' | 'changed' }
/** Put one edition right. Also of an issue some readers may have: its page comes up when the mail service confirms that. `base` is the `at` it was typed on: a correction made on another device since is not written over. */
export async function fixOnSite(o: { issueDate: string; language: 'en' | 'zh'; words: Pick<SiteEdition, 'subject' | 'previewText' | 'bodyMarkdown'>; writtenBy?: string; base: string | null }): Promise<Fixed> {
  const day = and(eq(sentEmails.issueDate, o.issueDate), isNotNull(sentEmails.slug), or(published, mayBeOut)), [there] = await db.select().from(sentEmails).where(day).limit(1)
  if (!there) return { ok: false, code: 'not_on_site', error: 'The issue for that day isn’t on the site, so nothing was changed.' }
  const now = onSite(there, o.language), writtenBy = o.writtenBy ?? now.writtenBy
  if (hasText(now.bodyMarkdown) && now.subject === o.words.subject && now.previewText === o.words.previewText && now.bodyMarkdown.trim() === o.words.bodyMarkdown && now.writtenBy === writtenBy) return { ok: true, slug: there.slug! }
  const edition: SiteEdition = { ...o.words, writtenBy, at: new Date().toISOString() }
  const [done] = await db.update(sentEmails).set({ siteCopy: sql`COALESCE(${sentEmails.siteCopy}, '{}'::jsonb) || ${JSON.stringify({ [o.language]: edition })}::jsonb` })
    .where(and(day, sql`COALESCE(${sentEmails.siteCopy} -> ${o.language}::text ->> 'at', '') = ${o.base ?? ''}`)).returning({ slug: sentEmails.slug })
  return done ? { ok: true, slug: done.slug! } : { ok: false, code: 'changed', error: 'This page was changed somewhere else after you opened it, so nothing was changed now. Reload to see it. Your words are kept on this device.' }
}
