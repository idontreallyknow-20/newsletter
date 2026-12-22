// Shared plumbing for the cron routes, the skip endpoint and every sender.
import { createHash, timingSafeEqual } from 'crypto'
import { db } from '@/lib/db'
import { settings, sendLog } from '@/lib/schema'
import { sendEmail, type Sender } from '@/lib/email'
import { escapeHtml } from '@/lib/email-template'
import { errorMessage } from '@/lib/errors'
import { SITE_URL } from '@/lib/seo'
import { oneLine } from '@/lib/settings'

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

/** Email the owner when a cron step fails. Never throws, and says whether it got through. */
export async function notifyOwner(s: Record<string, string>, subject: string, text: string): Promise<boolean> {
  const { ownerEmail } = senderFrom(s)
  try {
    if (!ownerEmail) return false
    const html = `<pre style="font:15px/1.5 Helvetica,Arial,sans-serif;white-space:pre-wrap">${escapeHtml(text)}</pre>`
    await sendEmail({ to: ownerEmail, subject, html, text }, mailSender(s))
    return true
  } catch (err) {
    console.error('[notifyOwner] failed:', errorMessage(err))
    return false
  }
}

export { errorMessage }
