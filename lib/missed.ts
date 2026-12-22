// The failures nothing else can report: a morning when the send job never ran,
// which the next morning's generate job looks back at, and jobs that stopped
// running at all, which only the dashboard can say.
import { and, desc, eq, inArray, isNotNull, like, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { draftFor } from '@/lib/drafts'
import { deliveries, sendLog } from '@/lib/schema'
import { errorMessage, logRun, notifyOwner, senderFrom } from '@/lib/cron'
import { dayBefore, evaluateSend, NEWSLETTER_TZ } from '@/lib/schedule'
import { findIssue, hasRecord, restButton, whoHas } from '@/lib/send-issue'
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
    let message = '', subject = `${day} was missed`
    if (issue) {
      // Stopped before it reached everyone is a choice too.
      if (issue.status === 'sent' || issue.status === 'archived' || draft?.skippedAt) return
      const { have, maybe, left, refused } = await whoHas(issue), recorded = await hasRecord(issue.id), retry = `open Sent in the dashboard and press ${restButton(left)}`
      if (recorded && !have && !maybe) {
        const [why] = await db.select({ error: deliveries.error }).from(deliveries).where(and(eq(deliveries.sentEmailId, issue.id), eq(deliveries.status, 'failed'), isNotNull(deliveries.error))).limit(1)
        message = `Missed: nobody got "${issue.subject}" on ${day}.${why ? ` The mail service refused it every time: ${why.error}` : ''}\n\nIf it is still worth reading once that is fixed, ${retry}.`
      } else if (recorded && left === refused) {
        // The mail service refused an address. That was said when it happened, and Readers is where it ends.
        if (!maybe) return
        subject = `Nobody knows whether ${day} arrived`
        message = `Missed: the mail service never answered about "${issue.subject}" on ${day}, so ${maybe} ${maybe === 1 ? 'reader' : 'readers'} may have it or not. ${have ? `${have} ${have === 1 ? 'has' : 'have'} it. ` : ''}Look in Resend to see which. Nobody is mailed twice.`
      } else message = `Missed: some readers never got "${issue.subject}" on ${day}. If it is still worth reading, ${retry}.`
    } else {
      // Skipped, switched off, nothing written, not a send day: all choices, not accidents. A preview that never came is one.
      const decision = evaluateSend({ settings: s, issueDate: day, draft, alreadySent: false })
      if (!decision.ok && decision.reason !== 'no_preview') return
      message = `Missed: "${draft?.subject || 'The issue'}" was ready for ${day} but was never sent${decision.ok ? '' : ', because your preview never reached you'}. It will not go out on its own now. To send it anyway, open it in Write: ${senderFrom(s).baseUrl}/compose/en?date=${day}. Press Send now there, or pick another day for it.`
    }
    await logRun({ job: 'send', issueDate: day, status: 'error', message })
    await notifyOwner(s, `[Daily Brief] ${subject}`, message)
  } catch (err) {
    console.error('[missed] check failed:', errorMessage(err))
  }
}

/** The jobs run every morning, whatever the schedule says, and Vercel can be an hour late. */
const SILENT_MS = 26 * 3_600_000
/** Lines in the log that no morning job wrote: Send now, the retry button, the dashboard, a save that mailed a preview, and a queue file pushed to GitHub. */
const BY_HAND = '" from Write: |" to \\d+ who missed it|from the dashboard|^Saved|^Queue (file|commit)|^queue/.* not found|^You wrote this one yourself|new file was left out'

/** Everything Today lists under "Needs fixing". */
export async function warnings(s: Record<string, string>): Promise<SettingsWarning[]> {
  const w = settingsWarnings(s)
  if (s.autosend_enabled !== 'true' || !process.env.CRON_SECRET) return w // without the secret, that is the reason, and it is on the list
  // An older version only writes the log, so after a rollback that is the newer of the two. What the owner did by hand is in there too, and
  // says nothing about the jobs. On a new site there is neither, so the clock starts when its tables were made.
  const [log] = await db.select({ at: sendLog.createdAt }).from(sendLog).where(and(inArray(sendLog.job, ['generate', 'send']), sql`COALESCE(${sendLog.message}, '') !~ ${BY_HAND}`)).orderBy(desc(sendLog.createdAt)).limit(1)
  const last = Math.max(s.job_ran_at ? Date.parse(s.job_ran_at) : 0, log?.at.getTime() ?? 0) || undefined, since = last ?? Math.min(...Object.keys(s).filter(k => k.startsWith('migration:')).map(k => Date.parse(s[k])))
  if (!(Date.now() - since > SILENT_MS) || since === Infinity) return w
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: NEWSLETTER_TZ, month: 'long', day: 'numeric' }).format(new Date(since))
  return [{ key: 'JOBS', message: `${last ? `No morning job has run since ${day}` : 'No morning job has ever run'}, so nothing goes out on its own. Look under Cron Jobs in Vercel.` }, ...w]
}
