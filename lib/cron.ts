// Shared plumbing for the cron routes, the skip endpoint and every sender.
import { createHash, timingSafeEqual } from 'crypto'
import { and, eq, notLike } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings, sendLog } from '@/lib/schema'
import { EmailError, sendEmail, type OutgoingEmail, type Sender } from '@/lib/email'
import { escapeHtml } from '@/lib/email-template'
import { errorMessage } from '@/lib/errors'
import { SITE_URL } from '@/lib/seo'
import { oneLine, OWNER_MAIL, readOwnerMail, type OwnerMail } from '@/lib/settings'

const digest = (s: string) => createHash('sha256').update(s).digest()

export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  // Hashing first gives equal lengths, so the comparison says nothing about the secret.
  return timingSafeEqual(digest(req.headers.get('authorization') || ''), digest(`Bearer ${secret}`))
}

export async function loadSettings(): Promise<Record<string, string>> {
  const rows = await db.select().from(settings)
  const s: Record<string, string> = {}
  for (const row of rows) if (row.value) s[row.key] = row.value
  return s
}

/** The bare domain redirects to www. A redirect drops the Authorization header, and one-click unsubscribe may not point at one (RFC 8058). */
const siteBase = () => (process.env.NEXT_PUBLIC_BASE_URL?.trim() || SITE_URL).replace(/\/+$/, '').replace(/^https?:\/\/dailybriefhq\.com(?=\/|$)/i, SITE_URL)

export function senderFrom(s: Record<string, string>) {
  return {
    fromName: s.from_name || 'Joseph',
    fromEmail: s.from_email || process.env.FROM_EMAIL || '',
    ownerEmail: s.owner_email || process.env.OWNER_EMAIL || '',
    newsletterName: oneLine(s.newsletter_name) || 'Daily Brief',
    baseUrl: siteBase(),
    replyTo: s.reply_to || '',
    mailingAddress: oneLine(s.mailing_address),
  }
}

/** Who the email is from, for lib/email. Throws when no address is set. */
export function mailSender(s: Record<string, string>): Sender {
  const { fromName, fromEmail, replyTo } = senderFrom(s)
  if (!fromEmail) throw new Error('No from email configured (Settings or FROM_EMAIL)')
  return { fromName, fromEmail, replyTo: replyTo || undefined }
}

export async function logRun(entry: {
  job: 'generate' | 'send' | 'skip' | 'signup' | 'webhook'
  issueDate: string
  status: 'ok' | 'skipped' | 'error'
  message: string
  detail?: unknown
}) {
  try {
    await db.insert(sendLog).values({
      createdAt: new Date(),
      job: entry.job,
      issueDate: entry.issueDate,
      status: entry.status,
      message: entry.message,
      detail: entry.detail === undefined ? null : JSON.stringify(entry.detail).slice(0, 4000),
    })
  } catch (err) {
    console.error('[send_log] write failed:', errorMessage(err))
  }
}

const keep = (key: string, value: string) => db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } })
const quietly = (work: Promise<unknown>) => work.then(() => {}, err => console.error('[owner] could not be written down:', errorMessage(err)))

/** Today shows this until a later mail to the owner goes through (lib/settings.ts). Never throws. */
export const noteOwnerMail = (note: OwnerMail) => quietly(keep(OWNER_MAIL, JSON.stringify(note)))

/** A mail did arrive in the inbox that had bounced. */
export async function forgetBounce(to: string[]) {
  const [row] = await db.select().from(settings).where(eq(settings.key, OWNER_MAIL)).limit(1), note = row?.value ? readOwnerMail({ [OWNER_MAIL]: row.value }) : null
  if (note?.kind === 'bounced' && to.includes(note.address)) await keep(OWNER_MAIL, '')
}

/** A morning job started. Today warns when that stops happening. Never throws. */
export const jobRan = () => quietly(keep('job_ran_at', new Date().toISOString()))

/** Every mail to the owner goes through here. Throws like sendEmail, and writes down what happened. */
export async function mailOwner(s: Record<string, string>, mail: OutgoingEmail, key?: string) {
  try {
    await sendEmail(mail, mailSender(s), key)
    // Accepted is not delivered, so a bounce stays until the webhook hears of a delivery.
    await quietly(db.update(settings).set({ value: '' }).where(and(eq(settings.key, OWNER_MAIL), notLike(settings.value, '%"kind":"bounced"%'))))
  } catch (err) {
    await noteOwnerMail({ kind: err instanceof EmailError && err.kind === 'unknown' ? 'unsure' : 'refused', at: new Date().toISOString(), address: senderFrom(s).fromEmail, reason: errorMessage(err) })
    throw err
  }
}

/**
 * Email the owner when a cron step fails. Never throws, and says whether it got
 * through. An alert about a refused From address can't leave from that address,
 * so it is tried once more from the one in FROM_EMAIL. `key` makes repeats of
 * one alert a single email.
 */
export async function notifyOwner(s: Record<string, string>, subject: string, text: string, key?: string): Promise<boolean> {
  const { ownerEmail, fromEmail, fromName } = senderFrom(s), spare = process.env.FROM_EMAIL?.trim()
  if (!ownerEmail) return false
  const mail = (text: string) => ({ to: ownerEmail, subject, text, html: `<pre style="font:15px/1.5 Helvetica,Arial,sans-serif;white-space:pre-wrap">${escapeHtml(text)}</pre>` })
  try {
    await mailOwner(s, mail(text), key)
    return true
  } catch (err) {
    console.error('[notifyOwner] failed:', errorMessage(err))
    // One that may have arrived is not sent twice.
    if (!spare || spare === fromEmail || !(err instanceof EmailError) || err.kind === 'unknown') return false
    try {
      await sendEmail(mail(`${text}\n\nThis alert came from ${spare}, because mail from the From address in Settings was refused. ${errorMessage(err)}`), { fromName, fromEmail: spare }, key && `${key}-spare`)
      return true
    } catch (again) {
      console.error('[notifyOwner] failed from FROM_EMAIL too:', errorMessage(again))
      return false
    }
  }
}

export { errorMessage }
