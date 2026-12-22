export const maxDuration = 60

import { NextResponse } from 'next/server'
import { and, eq, isNull } from 'drizzle-orm'
import { hasText, usable } from '@/lib/byline'
import { errorMessage, loadSettings, logRun, senderFrom } from '@/lib/cron'
import { db } from '@/lib/db'
import { draftFor, kept } from '@/lib/drafts'
import { ensureSchema } from '@/lib/ensure-schema'
import { isDay, rowId } from '@/lib/run'
import { MissingSecretError } from '@/lib/secret'
import { drafts, type SentEmail } from '@/lib/schema'
import { deliverIssue, findIssue, hasRecord, reviseUnsent, sameIssue, type Edition } from '@/lib/send-issue'
import { revalidateSite } from '@/lib/revalidate'
import { corrected } from '@/lib/site-copy'
import { adminOnly } from '@/lib/admin-only'

/**
 * "Send to those who missed it." Body: { issueDate } or { id }.
 * Only ever reaches readers of that issue who are marked as missed and are
 * still on the list. People who joined later are not added. When nobody has it
 * yet, they get the text as it is saved now. Once somebody has it, the others
 * get that same text, and `older` says that the saved one is another, or the page was put right on the site.
 */
export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  const deadline = Date.now() + 52_000
  try {
    const body = await req.json().catch(() => null)
    const id = rowId(body?.id) ?? undefined, issueDate = isDay(body?.issueDate) ? body.issueDate : undefined
    if (id === undefined && !issueDate) return NextResponse.json({ error: 'issueDate (YYYY-MM-DD) or id is required' }, { status: 400 })

    await ensureSchema()
    const issue = await findIssue({ id, issueDate })
    if (!issue) return NextResponse.json({ error: 'No issue was sent for that date' }, { status: 404 })
    if (!(await hasRecord(issue.id))) return NextResponse.json({ error: 'This issue has no list of who got it, so there is nobody to resend to' }, { status: 409 })
    const s = await loadSettings(), saved = await savedNow(issue, s), other = !!saved && !sameIssue(issue, saved.en, saved.zh)
    const revised = other && saved!.seen && await reviseUnsent(issue.id, saved!.en, saved!.zh)
    const report = await deliverIssue(issue.id, s, { deadline, byHand: true })
    if (!report) return NextResponse.json({ error: 'This issue is being sent right now. Give it a minute.' }, { status: 409 })
    await logRun({
      job: 'send', issueDate: issue.issueDate ?? '', status: report.missed + report.unknown ? 'error' : 'ok',
      message: `Sent "${revised ? saved!.en.subject : issue.subject}" to ${report.sentNow} who missed it${report.missed ? `; ${report.missed} still not reached` : ''}${report.unknown ? `; ${report.unknown} may have it, no answer came back` : ''}`, detail: report.errors.length ? report.errors : undefined,
    })
    if (report.sentNow) revalidateSite()
    return NextResponse.json({ success: report.missed === 0, ...report, older: !revised && (other || fixedOnSite(issue)) && report.sentNow > 0 })
  } catch (err) {
    console.error('[send/retry] failed:', errorMessage(err))
    return NextResponse.json({ error: err instanceof MissingSecretError ? err.message : 'Retry failed' }, { status: 500 })
  }
}

/** Does the site show other words than the ones that were mailed? */
function fixedOnSite(issue: SentEmail): boolean {
  const c = corrected(issue)
  return !sameIssue(issue, { ...c, bodyMarkdown: c.bodyMarkdown ?? '' }, c.bodyMarkdownZh ? { subject: c.subjectZh ?? '', previewText: c.previewTextZh, bodyMarkdown: c.bodyMarkdownZh, writtenBy: c.writtenByZh } : null)
}

/** What is saved for this issue now, in both editions. `seen`: the owner wrote or changed it, or had its preview. Null when no draft goes with it. */
async function savedNow(issue: SentEmail, s: Record<string, string>): Promise<{ en: Edition; zh: Edition | null; seen: boolean } | null> {
  const [row] = issue.issueDate ? [await draftFor(issue.issueDate, 'en')] : await db.select().from(drafts).where(and(eq(drafts.sentId, issue.id), isNull(drafts.issueDate))).limit(1)
  if (!row || !hasText(row.bodyMarkdown)) return null
  const en: Edition = { subject: row.subject || senderFrom(s).newsletterName, previewText: row.previewText, bodyMarkdown: row.bodyMarkdown, writtenBy: row.writtenBy }, seen = kept(row) || !!row.previewSentAt
  if (!issue.issueDate) return { en, zh: row.language === 'zh' ? en : null, seen }
  const zh = usable(await draftFor(issue.issueDate, 'zh'), en.bodyMarkdown)
  return { en, zh: zh && { subject: zh.subject || en.subject, previewText: zh.previewText, bodyMarkdown: zh.bodyMarkdown!, writtenBy: zh.writtenBy }, seen }
}
