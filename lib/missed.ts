// The failures nothing else can report: a morning when the send job never ran,
// which the next morning's generate job looks back at, and jobs that stopped
// running at all, which only the dashboard can say.
import { and, desc, eq, inArray, like } from 'drizzle-orm'
import { db } from '@/lib/db'
import { draftFor } from '@/lib/drafts'
import { sendLog } from '@/lib/schema'
import { errorMessage, logRun, notifyOwner } from '@/lib/cron'
import { dayBefore, evaluateSend, NEWSLETTER_TZ } from '@/lib/schedule'
import { findIssue } from '@/lib/send-issue'
import { settingsWarnings, type SettingsWarning } from '@/lib/settings'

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

/** The jobs run every morning, whatever the schedule says, and Vercel can be an hour late. */
const SILENT_MS = 26 * 3_600_000

/** Everything Today lists under "Needs fixing". */
export async function warnings(s: Record<string, string>): Promise<SettingsWarning[]> {
  const w = settingsWarnings(s)
  if (s.autosend_enabled !== 'true' || !process.env.CRON_SECRET) return w // without the secret, that is the reason, and it is on the list
  // Before this was kept there was only the log. On a new site there is neither, so the clock starts when its tables were made.
  const [log] = s.job_ran_at ? [] : await db.select({ at: sendLog.createdAt }).from(sendLog).where(inArray(sendLog.job, ['generate', 'send'])).orderBy(desc(sendLog.createdAt)).limit(1)
  const last = s.job_ran_at ? Date.parse(s.job_ran_at) : log?.at.getTime(), since = last ?? Math.min(...Object.keys(s).filter(k => k.startsWith('migration:')).map(k => Date.parse(s[k])))
  if (!(Date.now() - since > SILENT_MS) || since === Infinity) return w
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: NEWSLETTER_TZ, month: 'long', day: 'numeric' }).format(new Date(since))
  return [{ key: 'JOBS', message: `${last ? `No morning job has run since ${day}` : 'No morning job has ever run'}, so nothing goes out on its own. Look under Cron Jobs in Vercel.` }, ...w]
}
