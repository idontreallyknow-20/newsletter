// Joining, confirming and leaving the list. Every change to a reader's status
// that a reader causes happens here.
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { background } from '@/lib/background'
import { confirmEmail, deliverMail, returnEmail, welcomeEmail, type MailReader } from '@/lib/mails'
import { errorMessage, loadSettings, logRun } from '@/lib/cron'
import { syncToResendAudience, type OutgoingEmail } from '@/lib/email'
import { rateLimit } from '@/lib/rate-limit'
import { getIssueDate } from '@/lib/schedule'
import type { Grant } from '@/lib/token'

const DAY = 86_400_000

/** A failed welcome or confirm email shows up in the run log. By reader number: the log is not a place for addresses. */
async function mail(kind: 'welcome' | 'confirm' | 'return', id: number, build: (s: Record<string, string>) => OutgoingEmail, key?: string) {
  try {
    const s = await loadSettings()
    await deliverMail(s, build(s), key)
  } catch (err) {
    const what = { welcome: 'Welcome', confirm: 'Confirmation', return: 'Come-back' }[kind]
    await logRun({ job: 'signup', issueDate: getIssueDate(), status: 'error', message: `${what} email to reader #${id} was not sent. ${errorMessage(err)}` })
  }
}

/**
 * Someone typed an address into a form. What happens next depends on the
 * address, and nothing about it is ever told to the person typing: the caller
 * gives one answer for all of these, and the emails go out after it.
 *
 *  new           on the list, with a welcome (or a confirmation, when double opt-in is on)
 *  pending       the confirmation again
 *  left before   "want back in?", and they stay off until they press the button
 *  active        nothing. They already get the issue, and a "you are already on
 *                the list" note would let a stranger make us email them.
 *  bounced or complained   nothing, ever
 */
export async function signUp(reader: MailReader & { name?: string }, doubleOptIn: boolean) {
  const now = new Date()
  // The unique index decides who was first. Two clicks at once cannot both insert.
  const [created] = await db.insert(subscribers).values({
    email: reader.email, name: reader.name, language: reader.language, frequency: reader.frequency,
    status: doubleOptIn ? 'pending' : 'active', consentAt: now, consentSource: 'site',
  }).onConflictDoNothing().returning({ id: subscribers.id })
  const [row] = await db.select({ id: subscribers.id, status: subscribers.status }).from(subscribers).where(eq(subscribers.email, reader.email)).limit(1)
  if (!row) return

  background('signup', async () => {
    if (created && !doubleOptIn) {
      await Promise.all([
        mail('welcome', row.id, s => welcomeEmail(s, reader), `welcome-${row.id}`),
        syncToResendAudience({ email: reader.email, firstName: reader.name, language: reader.language }),
      ])
      return
    }
    const kind = row.status === 'pending' ? 'confirm' : row.status === 'unsubscribed' || row.status === 'archived' ? 'return' : null
    // Three a day for one address, whoever is asking.
    if (!kind || !(await rateLimit(`mail:${reader.email}`, 3, DAY))) return
    await mail(kind, row.id, s => (kind === 'confirm' ? confirmEmail : returnEmail)(s, reader))
  })
}

/** The button on /confirm or "Put me back" was pressed. True when the reader is on the list afterwards. */
export async function acceptGrant(grant: Grant): Promise<boolean> {
  const now = new Date()
  const from = grant.purpose === 'confirm' ? ['pending'] : ['unsubscribed', 'archived', 'pending']
  const [row] = await db.update(subscribers)
    .set({ status: 'active', language: grant.language, frequency: grant.frequency, confirmedAt: now, consentAt: now, consentSource: 'confirmed' })
    .where(and(eq(subscribers.email, grant.email), inArray(subscribers.status, from)))
    .returning({ id: subscribers.id })
  if (row) {
    const reader: MailReader = { email: grant.email, language: grant.language, frequency: grant.frequency }
    background('confirm', async () => {
      await Promise.all([
        grant.purpose === 'confirm' ? mail('welcome', row.id, s => welcomeEmail(s, reader), `welcome-${row.id}`) : null,
        syncToResendAudience({ email: grant.email, language: grant.language }),
      ])
    })
    return true
  }
  // Pressed twice, or opened on a second device: already done is still done.
  const [current] = await db.select({ status: subscribers.status }).from(subscribers).where(eq(subscribers.email, grant.email)).limit(1)
  return current?.status === 'active'
}

/** Take a reader off the list. A bounce or complaint on record stays on record. */
export async function leave(email: string): Promise<MailReader | null> {
  const [row] = await db.select({ language: subscribers.language, frequency: subscribers.frequency }).from(subscribers).where(eq(subscribers.email, email)).limit(1)
  if (!row) return null
  await db.update(subscribers).set({ status: 'unsubscribed' })
    .where(and(eq(subscribers.email, email), inArray(subscribers.status, ['active', 'pending', 'archived'])))
  background('unsubscribe', () => syncToResendAudience({ email, unsubscribed: true, language: row.language }))
  return { email, language: row.language === 'zh' ? 'zh' : 'en', frequency: row.frequency === 'daily' || row.frequency === 'both' ? row.frequency : 'weekly' }
}
