export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { and, asc, gte, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { drafts, sentEmails } from '@/lib/schema'
import { loadSettings, senderFrom, logRun, errorMessage } from '@/lib/cron'
import { ensureSchema } from '@/lib/ensure-schema'
import { buildEmailHtml } from '@/lib/email-template'
import { markdownToHtml } from '@/lib/markdown'
import { listQueuedDates, queuedFromGitHub } from '@/lib/queue'
import { aiDrafts, hasText, usable, writer, type Writer } from '@/lib/byline'
import { draftFor, kept, placeAiDraft, sentOn, setStopped, written } from '@/lib/drafts'
import { previewLate, sendOwnerPreview } from '@/lib/preview'
import { warnings } from '@/lib/missed'
import { closeDead, findIssue, tooLong } from '@/lib/send-issue'
import { isDay } from '@/lib/run'
import { progress, stopDay } from '@/lib/stop'
import { getIssueDate, evaluateSend, runsLeft, SEND_REASON_TEXT, type SendBlockReason } from '@/lib/schedule'
import { adminOnly } from '@/lib/admin-only'

export interface PreviewItem {
  issueDate: string
  source: 'database' | 'github'
  subject: string
  previewText: string
  words: number
  hasZh: boolean
  previewSentAt: string | null
  skipped: boolean
  sent: boolean
  /** Why the 7 AM job would not send this today, if it would not. */
  blocker: string | null
  reason: SendBlockReason | null
  /** Size in KB when an edition is too long for Gmail, which would hide the unsubscribe link. */
  tooLongKb: number | null
  html: string
  zhHtml: string | null
  /** For opening the draft in Write. Null while the file is only on GitHub. */
  draftId: number | null
  zhDraftId: number | null
  writtenBy: Writer
  /** False for a draft from before the site kept track of who wrote what. It is shown as AI until the owner says. */
  authorKnown: boolean
  /** The text was edited after your copy was mailed, so your copy is out of date. */
  changed: boolean
  /** There is a Chinese draft, but it is for the story this one replaced. */
  zhStale: boolean
}

/** Today's and upcoming issues: drafts in the database plus files on GitHub not yet imported. */
export async function GET() {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    await ensureSchema()
    await closeDead()
    const s = await loadSettings()
    const { newsletterName, baseUrl, mailingAddress, replyTo } = senderFrom(s)
    const today = getIssueDate()

    const [rows, sent, ghDates] = await Promise.all([
      db.select().from(drafts).where(gte(drafts.issueDate, today)).orderBy(asc(drafts.issueDate), sql`(${written(drafts.bodyMarkdown)}) ASC`, sql`(${drafts.writtenBy} = 'owner') ASC NULLS FIRST`, asc(drafts.updatedAt)),
      db.select({ issueDate: sentEmails.issueDate }).from(sentEmails).where(and(gte(sentEmails.issueDate, today), ne(sentEmails.status, 'failed'))),
      aiDrafts(s) ? listQueuedDates() : [],
    ])
    const sentDates = new Set(sent.map(r => r.issueDate))
    const byDate = new Map<string, { en?: typeof rows[number]; zh?: typeof rows[number] }>()
    // Should an old database hold two for a day, the last one read is the one draftFor() picks.
    for (const r of rows) {
      if (!r.issueDate) continue
      const entry = byDate.get(r.issueDate) || {}
      // A stop on either one stops the day, as in draftFor().
      if (r.language === 'zh') entry.zh = r; else entry.en = { ...r, skippedAt: r.skippedAt ?? entry.en?.skippedAt ?? null }
      byDate.set(r.issueDate, entry)
    }

    const render = (subject: string, bodyMarkdown: string, issueDate: string, language: 'en' | 'zh', previewText?: string | null, by?: { writtenBy: Writer; writtenByZh?: Writer }) =>
      buildEmailHtml({ newsletterName, subject, issueDate, language, bodyHtml: markdownToHtml(bodyMarkdown, baseUrl), mailingAddress, replies: !!replyTo, unsubscribeUrl: `${baseUrl}/unsubscribe`, preferencesUrl: `${baseUrl}/preferences`, siteUrl: baseUrl, previewText: previewText || undefined, ...by })

    const size = (html: string) => ({ html, tooLongKb: tooLong(html) })
    const items: PreviewItem[] = []
    for (const [issueDate, { en, zh: zhRow }] of Array.from(byDate.entries())) {
      const zh = usable(zhRow, en?.bodyMarkdown), by = { writtenBy: writer(en?.writtenBy), writtenByZh: writer(zh?.writtenBy) }
      if (!en || !hasText(en.bodyMarkdown)) {
        if (en?.skippedAt) items.push({ issueDate, source: 'database', subject: '(skipped, no draft)', previewText: '', words: 0, hasZh: false, previewSentAt: null, skipped: true, sent: false, blocker: SEND_REASON_TEXT.skipped, reason: 'skipped', tooLongKb: null, html: '', zhHtml: null, draftId: null, zhDraftId: null, writtenBy: 'ai', authorKnown: true, changed: false, zhStale: false })
        continue
      }
      const decision = evaluateSend({ settings: s, issueDate, draft: en, alreadySent: sentDates.has(issueDate), now: new Date() })
      items.push({
        issueDate, source: 'database',
        subject: en.subject || newsletterName, previewText: en.previewText || '',
        words: en.bodyMarkdown.split(/\s+/).length, hasZh: !!zh?.bodyMarkdown,
        previewSentAt: en.previewSentAt ? en.previewSentAt.toISOString() : null,
        skipped: !!en.skippedAt, sent: sentDates.has(issueDate),
        blocker: decision.ok ? null : SEND_REASON_TEXT[decision.reason], reason: decision.ok ? null : decision.reason,
        ...size(render(en.subject || newsletterName, en.bodyMarkdown, issueDate, 'en', en.previewText, by)),
        zhHtml: zh?.bodyMarkdown ? render(zh.subject || en.subject || newsletterName, zh.bodyMarkdown, issueDate, 'zh', zh.previewText, by) : null,
        draftId: en.id, zhDraftId: zh?.id ?? null, writtenBy: by.writtenBy, authorKnown: !!en.writtenBy, changed: !!en.previewSentAt && !!en.editedAt && en.editedAt > en.previewSentAt, zhStale: !!zhRow?.bodyMarkdown && !zh,
      })
    }

    // Files on GitHub the 5 AM job has not imported yet.
    const pending = ghDates.filter(d => d >= today && !items.some(i => i.issueDate === d) && !sentDates.has(d)).slice(0, 5)
    const fetched = await Promise.all(pending.map(async d => ({ d, en: await queuedFromGitHub(d, 'en'), zh: await queuedFromGitHub(d, 'zh') })))
    for (const { d, en, zh } of fetched) {
      if (!en) continue
      items.push({
        issueDate: d, source: 'github', subject: en.subject, previewText: en.previewText,
        words: en.bodyMarkdown.split(/\s+/).length, hasZh: !!zh, previewSentAt: null, skipped: false, sent: false,
        blocker: 'Committed on GitHub but not imported yet. Import it to send the preview.', reason: 'no_draft',
        ...size(render(en.subject, en.bodyMarkdown, d, 'en', en.previewText)),
        zhHtml: zh ? render(zh.subject, zh.bodyMarkdown, d, 'zh', zh.previewText) : null,
        draftId: null, zhDraftId: null, writtenBy: 'ai', authorKnown: true, changed: false, zhStale: false,
      })
    }

    items.sort((a, b) => a.issueDate.localeCompare(b.issueDate))
    return NextResponse.json({ today, items, ownerEmail: senderFrom(s).ownerEmail, warnings: await warnings(s) })
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 })
  }
}

const OUT = 'This issue already went out, so there is nothing left to stop.'

/** Actions on one issue date: email the preview now, skip or unskip the day, import the GitHub file. */
export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  let body: { date?: string; action?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Body must be JSON' }, { status: 400 }) }
  const issueDate = body.date || ''
  if (!isDay(issueDate)) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 })

  try {
    await ensureSchema()
    const s = await loadSettings()

    if (body.action === 'import') {
      const taken = () => NextResponse.json({ error: 'You already wrote one for that day' }, { status: 409 })
      if (await sentOn(issueDate)) return NextResponse.json({ error: OUT }, { status: 409 })
      if (kept(await draftFor(issueDate, 'en'))) return taken()
      const en = await queuedFromGitHub(issueDate, 'en')
      if (!en) return NextResponse.json({ error: `queue/${issueDate}.en.json not found on GitHub` }, { status: 404 })
      const zh = await queuedFromGitHub(issueDate, 'zh')
      if (!await placeAiDraft(issueDate, en, zh, { skippedAt: null })) return taken()
      const { to } = await sendOwnerPreview({ settings: s, issueDate, issue: { ...en, writtenBy: 'ai' } })
      await logRun({ job: 'generate', issueDate, status: 'ok', message: `Imported queue/${issueDate}.en.json from the dashboard, preview sent to ${to}` })
      return NextResponse.json({ ok: true, sentTo: to })
    }

    const en = await draftFor(issueDate, 'en')
    if (body.action === 'skip' && (hasText(en?.bodyMarkdown) || await sentOn(issueDate))) {
      const stopped = await stopDay(s, issueDate)
      if (!stopped) return NextResponse.json({ error: OUT }, { status: 409 })
      await logRun({ job: 'skip', issueDate, status: 'ok', message: stopped.begun ? `Owner stopped the rest from the dashboard. ${stopped.text}` : 'Owner skipped the send from the dashboard' })
      return NextResponse.json({ ok: true, stopped: stopped.text })
    }
    // A day can be stopped before anything is written for it, and put back on too.
    if (!en || (!hasText(en.bodyMarkdown) && body.action !== 'unskip')) return NextResponse.json({ error: 'No draft for that date' }, { status: 404 })

    if (body.action === 'email') {
      const sentRow = await sentOn(issueDate)
      const { to } = await sendOwnerPreview({ settings: s, issueDate, issue: { subject: en.subject || 'Daily Brief', bodyMarkdown: en.bodyMarkdown!, previewText: en.previewText, writtenBy: en.writtenBy }, alreadySent: !!sentRow && sentRow.status !== 'failed' })
      await logRun({ job: 'generate', issueDate, status: 'ok', message: `Preview re-sent to ${to} from the dashboard` })
      return NextResponse.json({ ok: true, sentTo: to })
    }
    // Whatever is still to happen for this day: nothing, once the last run is over.
    const willSend = issueDate > getIssueDate() || (issueDate === getIssueDate() && runsLeft())
    if (body.action === 'unskip') {
      if ((await progress(await findIssue({ issueDate }))).over) return NextResponse.json({ error: OUT }, { status: 409 })
      await setStopped(issueDate, false)
      await logRun({ job: 'skip', issueDate, status: 'ok', message: 'Owner restored the send from the dashboard' })
      // The preview job leaves a stopped day alone, so its copy may still have to go to you first.
      return NextResponse.json({ ok: true, willSend, ...await previewLate(s, { ...en, skippedAt: null }) })
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 })
  }
}
