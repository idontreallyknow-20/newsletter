export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextResponse } from 'next/server'
import { and, eq, inArray } from 'drizzle-orm'
import Anthropic from '@anthropic-ai/sdk'
import { db } from '@/lib/db'
import { usable } from '@/lib/byline'
import { subscribers, drafts } from '@/lib/schema'
import { getIssueDate, evaluateSend, recipientFrequenciesFor, sendWindow, isSendDay, weeklyDay } from '@/lib/schedule'
import { translateIssue } from '@/lib/translate'
import { cronAuthorized, loadSettings, senderFrom, mailSender, logRun, notifyOwner, errorMessage } from '@/lib/cron'
import { ensureSchema } from '@/lib/ensure-schema'
import { signingSecret } from '@/lib/secret'
import { createIssue, deliverIssue, findIssue, type Edition, type Report } from '@/lib/send-issue'
import { revalidateSite } from '@/lib/revalidate'

const BUDGET_MS = 52_000

/**
 * The morning send. Runs three times (see vercel.json) and is safe to run any
 * number of times: the first run after 7:00 sends, later ones only reach
 * readers an earlier one missed.
 */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const deadline = Date.now() + BUDGET_MS
  const issueDate = getIssueDate()
  const skip = (reason: string) => NextResponse.json({ skipped: true, reason, issueDate })
  let s: Record<string, string> = {}
  try {
    // Idempotent. A deploy that adds a column must not be able to break the morning.
    await ensureSchema()
    s = await loadSettings()

    const window = sendWindow()
    if (window === 'too_early') return skip('too_early') // in winter the first run is at 6; nothing to log

    const [[enDraft], [zhRow], existing] = await Promise.all([
      db.select().from(drafts).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, 'en'))).limit(1),
      db.select().from(drafts).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, 'zh'))).limit(1),
      findIssue({ issueDate }),
    ])

    // Today's issue is out. Finish it for anyone an earlier run missed.
    if (existing) {
      const unfinished = existing.status === 'sending' || existing.status === 'partial' || existing.status === 'failed'
      if (!unfinished) return skip('already_sent')
      const stop = s.autosend_enabled !== 'true' ? 'autosend_off' : enDraft?.skippedAt ? 'skipped' : window === 'too_late' ? 'too_late' : null
      if (stop) {
        await logRun({ job: 'send', issueDate, status: 'skipped', message: stop })
        return skip(stop)
      }
      const report = await deliverIssue(existing.id, s, { deadline })
      if (!report) return skip('already_running')
      return finish(s, issueDate, existing.subject, report, true)
    }

    const decision = evaluateSend({ settings: s, issueDate, draft: enDraft, alreadySent: false })
    if (!decision.ok) {
      await logRun({ job: 'send', issueDate, status: 'skipped', message: decision.reason })
      return skip(decision.reason)
    }
    if (window === 'too_late') {
      await logRun({ job: 'send', issueDate, status: 'skipped', message: 'too_late' })
      await notifyOwner(s, `[Daily Brief] Today's issue was held (${issueDate})`,
        `The send job did not run this morning and only started after noon, so "${enDraft.subject}" was not sent. It will not go out tomorrow either.\n\nTo send it now, open Compose, load the draft and press Send.`)
      return skip('too_late')
    }

    // Check everything that could stop the send before the day is claimed.
    signingSecret()
    mailSender(s)
    const { newsletterName } = senderFrom(s)
    const en: Edition = { subject: enDraft.subject || newsletterName, previewText: enDraft.previewText, bodyMarkdown: enDraft.bodyMarkdown!, writtenBy: enDraft.writtenBy }
    const frequencies = recipientFrequenciesFor(s, issueDate)
    const zhDraft = usable(zhRow)
    const zh = zhDraft?.bodyMarkdown
      ? { subject: zhDraft.subject || en.subject, previewText: zhDraft.previewText, bodyMarkdown: zhDraft.bodyMarkdown, writtenBy: zhDraft.writtenBy }
      : await translateNow(en, frequencies, issueDate)

    // The unique index on issue_date means a second trigger gets nothing back.
    const issue = await createIssue({ issueDate, date: issueDate, en, zh, frequencies, languages: ['en', 'zh'] })
    if (!issue) return skip('already_sent')
    const report = await deliverIssue(issue.id, s, { deadline })
    if (!report) return skip('already_running')
    return finish(s, issueDate, en.subject, report, false)
  } catch (err) {
    const message = errorMessage(err)
    console.error('[send] failed:', message)
    // Out of the window or not a send day, there is nothing the owner has to fix this morning.
    await logRun({ job: 'send', issueDate, status: 'error', message })
    if (isSendDay(s.schedule_frequency, issueDate, weeklyDay(s))) {
      await notifyOwner(s, `[Daily Brief] Send failed for ${issueDate}`, `Today's issue did not go out.\n\nError: ${message}`)
    }
    return NextResponse.json({ error: 'Send failed', message, issueDate }, { status: 500 })
  }
}

/** The generate step may have run out of time for the Chinese edition. */
async function translateNow(en: Edition, frequencies: string[], issueDate: string): Promise<Edition | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null
  const [reader] = await db.select({ id: subscribers.id }).from(subscribers)
    .where(and(eq(subscribers.status, 'active'), eq(subscribers.language, 'zh'), inArray(subscribers.frequency, frequencies))).limit(1)
  if (!reader) return null
  try {
    const zh = await translateIssue(new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }), en.subject, en.bodyMarkdown, 20_000)
    const [old] = await db.select({ id: drafts.id }).from(drafts).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, 'zh'))).limit(1)
    if (old) await db.update(drafts).set({ ...zh, writtenBy: 'ai', skippedAt: null, updatedAt: new Date() }).where(eq(drafts.id, old.id))
    else await db.insert(drafts).values({ ...zh, language: 'zh', issueDate, writtenBy: 'ai' })
    return { ...zh, writtenBy: 'ai' }
  } catch (err) {
    console.error('[send] zh translation failed, sending English to Chinese readers:', errorMessage(err))
    return null
  }
}

async function finish(s: Record<string, string>, issueDate: string, subject: string, r: Report, resumed: boolean) {
  const short = r.missed + r.unknown
  const notes = [
    r.missed ? `${r.missed} not reached` : '',
    r.unknown ? `${r.unknown} unknown` : '',
    r.skipped ? `${r.skipped} left the list first` : '',
    senderFrom(s).mailingAddress ? '' : 'no mailing address in the footer (Settings)',
  ].filter(Boolean)
  await logRun({
    job: 'send', issueDate, status: short ? 'error' : 'ok',
    message: `${resumed ? 'Finished' : 'Sent'} "${subject}": ${r.sent} readers have it${notes.length ? `; ${notes.join('; ')}` : ''}`,
    detail: r.errors.length ? r.errors : undefined,
  })
  if (short) {
    await notifyOwner(s, r.sent ? `[Daily Brief] ${short} readers missed ${issueDate}` : `[Daily Brief] Send failed for ${issueDate}`,
      `"${subject}" reached ${r.sent} readers. ${r.missed} did not get it${r.unknown ? `, and ${r.unknown} may or may not have` : ''}.\n\n${r.errors.join('\n') || 'The job ran out of time.'}\n\nThe later runs this morning try the missed ones again. You can also press "Send to those who missed it" in the dashboard. Nobody is mailed twice.`)
  }
  if (r.sentNow || r.status === 'sent') revalidateSite()
  return NextResponse.json({ ok: r.status !== 'failed', issueDate, subject, ...r }, { status: r.status === 'failed' ? 500 : 200 })
}
