export const maxDuration = 60

import { NextResponse } from 'next/server'
import { errorMessage, loadSettings, logRun } from '@/lib/cron'
import { ensureSchema } from '@/lib/ensure-schema'
import { MissingSecretError } from '@/lib/secret'
import { deliverIssue, findIssue, hasRecord } from '@/lib/send-issue'
import { revalidateSite } from '@/lib/revalidate'

/**
 * "Send to those who missed it." Body: { issueDate } or { id }.
 * Only ever reaches readers of that issue who are marked as missed and are
 * still on the list. People who joined later are not added.
 */
export async function POST(req: Request) {
  const deadline = Date.now() + 52_000
  try {
    const body = await req.json().catch(() => null)
    const id = Number.isInteger(body?.id) ? body.id as number : undefined
    const issueDate = typeof body?.issueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.issueDate) ? body.issueDate as string : undefined
    if (id === undefined && !issueDate) return NextResponse.json({ error: 'issueDate (YYYY-MM-DD) or id is required' }, { status: 400 })

    await ensureSchema()
    const issue = await findIssue({ id, issueDate })
    if (!issue) return NextResponse.json({ error: 'No issue was sent for that date' }, { status: 404 })
    if (!(await hasRecord(issue.id))) return NextResponse.json({ error: 'This issue has no list of who got it, so there is nobody to resend to' }, { status: 409 })
    const report = await deliverIssue(issue.id, await loadSettings(), { deadline, includeRefused: true })
    if (!report) return NextResponse.json({ error: 'This issue is being sent right now. Give it a minute.' }, { status: 409 })
    await logRun({
      job: 'send', issueDate: issue.issueDate ?? '', status: report.missed + report.unknown ? 'error' : 'ok',
      message: `Sent "${issue.subject}" to ${report.sentNow} who missed it${report.missed ? `; ${report.missed} still not reached` : ''}`, detail: report.errors.length ? report.errors : undefined,
    })
    if (report.sentNow) revalidateSite()
    return NextResponse.json({ success: report.missed === 0, ...report })
  } catch (err) {
    console.error('[send/retry] failed:', errorMessage(err))
    return NextResponse.json({ error: err instanceof MissingSecretError ? err.message : 'Retry failed' }, { status: 500 })
  }
}
