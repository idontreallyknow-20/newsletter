// The owner's preview: the exact email subscribers will get, with a banner on
// top that carries the one-tap Skip link. Sending it is what arms the 7 AM job.
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { drafts, type Draft } from '@/lib/schema'
import { sendEmail } from '@/lib/email'
import { buildEmailHtml, buildEmailText, escapeHtml, formatIssueDate } from '@/lib/email-template'
import { markdownToHtml } from '@/lib/markdown'
import { markdownToText } from '@/lib/email-text'
import { signAction } from '@/lib/secret'
import { errorMessage, logRun, mailSender, senderFrom } from '@/lib/cron'
import { tooLong } from '@/lib/send-issue'
import { evaluateSend, getIssueDate, runsLeft, sendWindow } from '@/lib/schedule'

/** When this goes out, said so it is true at the moment the preview is sent. */
export function sendTimeNote(issueDate: string, now = new Date()): string {
  if (issueDate !== getIssueDate(now)) return `This goes to subscribers at about 7:00 AM Toronto on ${formatIssueDate(issueDate)} unless you stop it.`
  const window = sendWindow(now)
  if (window === 'too_early') return 'This goes to subscribers at about 7:00 AM Toronto today unless you stop it.'
  if (window === 'open' && runsLeft(now)) return 'It is past 7:00 AM, so this goes out within the hour. Skip it now if you do not want it sent.'
  return 'The last send of the morning has run, so this will not go out on its own today. Press Send now in the dashboard if you want it out.'
}

export function previewBanner(opts: { issueDate: string; skipUrl: string; previewUrl: string; alreadySent?: boolean; warnings?: string[] }) {
  const { issueDate, skipUrl, previewUrl, alreadySent, warnings = [] } = opts
  const note = alreadySent
    ? `This is what went out on ${formatIssueDate(issueDate)}.`
    : `<strong>Preview for ${formatIssueDate(issueDate)}.</strong> ${sendTimeNote(issueDate)}`
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;"
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="band" bgcolor="#0E1526" style="background:#0E1526;padding:18px 20px;${font}font-size:16px;line-height:1.5;color:#F4F5F2;">
      <p style="margin:0 0 14px;color:#F4F5F2;">${note}</p>${warnings.map(w => `
      <p style="margin:0 0 14px;color:#FFCF70;">${escapeHtml(w)}</p>`).join('')}
      ${alreadySent ? '' : `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;"><tr><td bgcolor="#F0431E" style="background:#F0431E;"><a href="${escapeHtml(skipUrl)}" style="display:inline-block;padding:14px 20px;${font}font-size:16px;font-weight:bold;color:#15181E;text-decoration:none;">Skip this send</a></td></tr></table>`}
      <a href="${escapeHtml(previewUrl)}" style="color:#F4F5F2;">Open in the dashboard</a>
    </td></tr></table>`
}

/**
 * Email the owner the preview for an issue date and record it on the draft.
 * Throws if the email cannot be sent, so callers can log the failure.
 */
export async function sendOwnerPreview(opts: {
  settings: Record<string, string>
  issueDate: string
  issue: { subject: string; bodyMarkdown: string; previewText?: string | null; writtenBy?: string | null }
  /** Override the recipient (Settings owner email by default). */
  to?: string
  /** True when the issue already went out and the banner should say so. */
  alreadySent?: boolean
}): Promise<{ to: string }> {
  const { settings: s, issueDate, issue } = opts
  const { newsletterName, ownerEmail, baseUrl, mailingAddress, replyTo } = senderFrom(s)
  const to = opts.to || ownerEmail
  if (!to) throw new Error('No owner email configured (Settings or OWNER_EMAIL)')
  const sender = mailSender(s)

  const skipUrl = `${baseUrl}/api/skip?date=${issueDate}&token=${signAction(`skip:${issueDate}`)}`
  const previewUrl = `${baseUrl}/preview`
  const shared = {
    newsletterName, subject: issue.subject, issueDate, previewText: issue.previewText || undefined, siteUrl: baseUrl, mailingAddress, replies: !!replyTo, writtenBy: issue.writtenBy,
    preferencesUrl: `${baseUrl}/preferences`, unsubscribeUrl: `${baseUrl}/unsubscribe`,
  }
  const render = (warnings: string[]) => buildEmailHtml({ ...shared, bodyHtml: markdownToHtml(issue.bodyMarkdown, baseUrl), banner: previewBanner({ issueDate, skipUrl, previewUrl, alreadySent: opts.alreadySent, warnings }) })
  const kb = tooLong(render([]))
  const html = render(kb ? [`This issue is ${kb} KB. Gmail cuts emails off at about 100 KB, which would hide the unsubscribe link. Shorten it.`] : [])
  const text = `${opts.alreadySent ? `This is what went out on ${issueDate}.` : `Preview for ${issueDate}. ${sendTimeNote(issueDate)}\nSkip this send: ${skipUrl}`}\nDashboard: ${previewUrl}\n\n${buildEmailText({ ...shared, bodyText: markdownToText(issue.bodyMarkdown, baseUrl) })}`
  // sendEmail throws when Resend refuses. The line below arms the 7 AM job, so it must never run after a refusal.
  await sendEmail({ to, subject: `[Preview ${issueDate}] ${issue.subject}`, html, text }, sender)
  await db.update(drafts).set({ previewSentAt: new Date() })
    .where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, 'en')))
  return { to }
}

/** The hour the preview job runs, in UTC. See vercel.json. */
const PREVIEW_JOB_UTC = 9

/**
 * Saved after this morning's preview job, so nothing would mail a copy and the
 * send would be held for it. Mail it now. Never throws: the draft is saved
 * either way, and the answer says what happened.
 */
export async function previewLate(s: Record<string, string>, draft: Draft, now = new Date()): Promise<{ previewTo?: string; previewError?: string }> {
  const today = getIssueDate(now)
  if (draft.issueDate !== today || draft.language !== 'en' || now.getTime() < Date.parse(`${today}T0${PREVIEW_JOB_UTC}:00:00Z`) || !runsLeft(now)) return {}
  const decision = evaluateSend({ settings: s, issueDate: today, draft, alreadySent: false })
  if (decision.ok || decision.reason !== 'no_preview') return {}
  try {
    const { to } = await sendOwnerPreview({ settings: s, issueDate: today, issue: { subject: draft.subject || senderFrom(s).newsletterName, bodyMarkdown: draft.bodyMarkdown!, previewText: draft.previewText, writtenBy: draft.writtenBy } })
    await logRun({ job: 'generate', issueDate: today, status: 'ok', message: `Saved this morning, preview sent to ${to}` })
    return { previewTo: to }
  } catch (err) {
    const message = errorMessage(err)
    await logRun({ job: 'generate', issueDate: today, status: 'error', message: `Saved, but the preview could not be sent: ${message}` })
    return { previewError: message }
  }
}
