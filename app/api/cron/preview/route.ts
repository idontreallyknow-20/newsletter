export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sentEmails } from '@/lib/schema'
import { cronAuthorized, loadSettings, logRun, notifyOwner, errorMessage } from '@/lib/cron'
import { ensureSchema } from '@/lib/ensure-schema'
import { queuedFromGitHub } from '@/lib/queue'
import { aiDrafts } from '@/lib/byline'
import { draftFor, kept, placeAiDraft } from '@/lib/drafts'
import { sendOwnerPreview } from '@/lib/preview'
import { isDay } from '@/lib/run'
import { getIssueDate } from '@/lib/schedule'

/**
 * Called by the GitHub Actions workflow the moment the Routine commits
 * queue/<date>.en.json: pull the file into the database as that day's draft
 * and email the owner the preview right away, instead of waiting for 5 AM.
 * Bearer CRON_SECRET. ?date=YYYY-MM-DD, defaults to today in Toronto.
 */
async function handle(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const url = new URL(req.url)
  const issueDate = url.searchParams.get('date') || getIssueDate()
  if (!isDay(issueDate)) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 })

  let s: Record<string, string> = {}
  try {
    await ensureSchema()
    s = await loadSettings()

    const [sentRow] = await db.select({ id: sentEmails.id }).from(sentEmails).where(eq(sentEmails.issueDate, issueDate)).limit(1)
    if (sentRow) {
      await logRun({ job: 'generate', issueDate, status: 'skipped', message: 'Queue file changed after the issue was already sent; ignored' })
      return NextResponse.json({ skipped: true, reason: 'already_sent', issueDate })
    }

    const leaveOut = async (own: boolean) => {
      await logRun({ job: 'generate', issueDate, status: 'skipped', message: own ? 'You wrote this one yourself, so the AI draft was left out' : 'AI drafts are off, so the new file was left out' })
      return NextResponse.json({ skipped: true, reason: own ? 'owner_wrote_it' : 'ai_drafts_off', issueDate })
    }
    const own = kept(await draftFor(issueDate, 'en'))
    if (own || !aiDrafts(s)) return leaveOut(own)

    const en = await queuedFromGitHub(issueDate, 'en')
    if (!en) {
      await logRun({ job: 'generate', issueDate, status: 'error', message: `queue/${issueDate}.en.json not found or invalid on GitHub` })
      return NextResponse.json({ error: 'not_found', issueDate }, { status: 404 })
    }
    const zh = await queuedFromGitHub(issueDate, 'zh')

    // The committed file replaces an older AI draft and keeps a skip the owner
    // recorded. It asks again whether the owner wrote one: GitHub took a while.
    if (!await placeAiDraft(issueDate, en, zh)) return leaveOut(true)

    const { to } = await sendOwnerPreview({ settings: s, issueDate, issue: { ...en, writtenBy: 'ai' } })
    await logRun({
      job: 'generate', issueDate, status: 'ok',
      message: `Queue commit picked up, preview sent to ${to}`,
      detail: { subject: en.subject, zh: !!zh, source: 'github-push' },
    })
    return NextResponse.json({ ok: true, issueDate, subject: en.subject, zh: !!zh, previewSentTo: to })
  } catch (err) {
    const message = errorMessage(err)
    console.error('[preview] failed:', message)
    await logRun({ job: 'generate', issueDate, status: 'error', message })
    await notifyOwner(s, `[Daily Brief] Preview failed for ${issueDate}`, `The queued issue was committed but the preview could not be sent.\n\nError: ${message}`)
    return NextResponse.json({ error: 'Preview failed', message, issueDate }, { status: 500 })
  }
}

export const GET = handle
export const POST = handle
