// The one failure nothing else can report: a morning when the send job never
// ran. The next morning's generate job looks back one day and says so.
import { and, eq, like } from 'drizzle-orm'
import { db } from '@/lib/db'
import { draftFor } from '@/lib/drafts'
import { sendLog } from '@/lib/schema'
import { errorMessage, logRun, notifyOwner } from '@/lib/cron'
import { dayBefore, evaluateSend } from '@/lib/schedule'
import { findIssue } from '@/lib/send-issue'

/** Tells the owner once. Never sends the old issue: yesterday's news stays yesterday's. Never throws. */
export async function reportMissedDay(s: Record<string, string>, today: string) {
  const day = dayBefore(today)
  try {
    const [draft, issue, [told]] = await Promise.all([
      draftFor(day, 'en'),
      findIssue({ issueDate: day }),
      db.select({ id: sendLog.id }).from(sendLog).where(and(eq(sendLog.issueDate, day), like(sendLog.message, 'Missed:%'))).limit(1),
    ])
    if (told) return
    let message = ''
    if (issue) {
      // Stopped before it reached everyone is a choice too.
      if (issue.status === 'sent' || issue.status === 'archived' || draft?.skippedAt) return
      message = `Missed: some readers never got "${issue.subject}" on ${day}. Press "Send to those who missed it" in the dashboard if it is still worth reading.`
    } else {
      // Skipped, switched off, nothing written, not a send day: all choices, not accidents. A preview that never came is one.
      const decision = evaluateSend({ settings: s, issueDate: day, draft, alreadySent: false })
      if (!decision.ok && decision.reason !== 'no_preview') return
      message = `Missed: "${draft?.subject || 'The issue'}" was ready for ${day} but was never sent${decision.ok ? '' : ', because your preview never reached you'}. It will not go out on its own now. To send it anyway, open it in Write.`
    }
    await logRun({ job: 'send', issueDate: day, status: 'error', message })
    await notifyOwner(s, `[Daily Brief] ${day} was missed`, message)
  } catch (err) {
    console.error('[missed] check failed:', errorMessage(err))
  }
}
