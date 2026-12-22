// The owner's preview: the exact email subscribers will get, with a banner on
// top that carries the one-tap Skip link. Sending it is what arms the 7 AM job.
import { and, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { drafts, type Draft } from '@/lib/schema'
import { buildEmailHtml, buildEmailText, escapeHtml, formatIssueDate } from '@/lib/email-template'
import { markdownToHtml } from '@/lib/markdown'
import { markdownToText } from '@/lib/email-text'
import { signAction } from '@/lib/secret'
import { errorMessage, loadSettings, logRun, mailOwner, mailSender, noteOwnerMail, senderFrom } from '@/lib/cron'
import { readOwnerMail } from '@/lib/settings'
import { tooLong } from '@/lib/send-issue'
import { draftFor, sentOn } from '@/lib/drafts'
import { evaluateSend, getIssueDate, runsLeft, sendWindow, type SendBlockReason } from '@/lib/schedule'

/** Why a day's issue would stay put even with its preview delivered. Said in the preview, which must not promise a send. */
const STAYS: Partial<Record<SendBlockReason, string>> = {
  skipped: 'You stopped this day, so nothing goes out. You can put it back on from the dashboard.',
  autosend_off: 'Automatic sending is off, so this will not go out on its own. Press Send now in the dashboard on the day if you want it out.',
  manual: 'No mornings are picked in Schedule, so this will not go out on its own. Press Send now in the dashboard on the day if you want it out.',
  not_send_day: 'It is not a send day on your schedule, so this will not go out on its own. Press Send now in the dashboard on the day if you want it out.',
  ai_off: 'AI wrote this one and AI drafts are switched off, so it will not go out. Write your own, or switch them back on in Schedule.',
}

/** When this goes out, said so it is true at the moment the preview is sent. */
export function sendTimeNote(issueDate: string, now = new Date(), blocked: SendBlockReason | null = null, last = !runsLeft(now)): string {
  if (blocked && STAYS[blocked]) return STAYS[blocked]
  if (issueDate !== getIssueDate(now)) return `This goes to subscribers at about 7:00 AM Toronto on ${formatIssueDate(issueDate)} unless you stop it.`
  const window = sendWindow(now)
  if (window === 'too_early') return 'This goes to subscribers at about 7:00 AM Toronto today unless you stop it.'
  if (window === 'open' && !last) return 'It is past 7:00 AM, so this goes out within the hour. Skip it now if you do not want it sent.'
  return 'The last send of the morning has run, so this will not go out on its own today. Press Send now in the dashboard if you want it out.'
}

export function previewBanner(opts: { issueDate: string; skipUrl: string; previewUrl: string; alreadySent?: boolean; warnings?: string[]; blocked?: SendBlockReason | null; last?: boolean }) {
  const { issueDate, skipUrl, previewUrl, alreadySent, warnings = [], blocked = null, last } = opts
  const note = alreadySent
    ? `This is what went out on ${formatIssueDate(issueDate)}.`
    : `<strong>Preview for ${formatIssueDate(issueDate)}.</strong> ${sendTimeNote(issueDate, new Date(), blocked, last)}`
  const font = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;"
  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="band" bgcolor="#0E1526" style="background:#0E1526;padding:18px 20px;${font}font-size:16px;line-height:1.5;color:#F4F5F2;">
      <p style="margin:0 0 14px;color:#F4F5F2;">${note}</p>${warnings.map(w => `
      <p style="margin:0 0 14px;color:#FFCF70;">${escapeHtml(w)}</p>`).join('')}
      ${alreadySent || blocked ? '' : `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;"><tr><td bgcolor="#F0431E" style="background:#F0431E;"><a href="${escapeHtml(skipUrl)}" style="display:inline-block;padding:14px 20px;${font}font-size:16px;font-weight:bold;color:#15181E;text-decoration:none;">Skip this send</a></td></tr></table>`}
      <a href="${escapeHtml(previewUrl)}" style="color:#F4F5F2;">Open in the dashboard</a>
    </td></tr></table>`
}

/**
 * Email the owner the preview for an issue date and record it on the draft,
 * unless the draft was changed while the email was on its way: then what they
 * have is not what would go out. `current` says which.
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
  /** Sent by the last run of the morning, so none comes after it. */
  last?: boolean
}): Promise<{ to: string; current: boolean }> {
  const { settings: s, issueDate, issue, last } = opts
  const { newsletterName, ownerEmail, baseUrl, mailingAddress, replyTo } = senderFrom(s)
  const to = opts.to || ownerEmail
  if (!to) throw new Error('No owner email configured (Settings or OWNER_EMAIL)')
  mailSender(s) // throws when there is no address to send from

  const [draft, out] = await Promise.all([draftFor(issueDate, 'en'), opts.alreadySent ?? sentOn(issueDate).then(Boolean)])
  const decision = evaluateSend({ settings: s, issueDate, alreadySent: out, draft: { bodyMarkdown: issue.bodyMarkdown, writtenBy: issue.writtenBy, skippedAt: draft?.skippedAt, previewSentAt: new Date() } })
  const blocked = decision.ok || out ? null : decision.reason
  const skipUrl = `${baseUrl}/api/skip?date=${issueDate}&token=${signAction(`skip:${issueDate}`)}`
  const previewUrl = `${baseUrl}/preview`
  const shared = {
    newsletterName, subject: issue.subject, issueDate, previewText: issue.previewText || undefined, siteUrl: baseUrl, mailingAddress, replies: !!replyTo, writtenBy: issue.writtenBy,
    preferencesUrl: `${baseUrl}/preferences`, unsubscribeUrl: `${baseUrl}/unsubscribe`,
  }
  const render = (warnings: string[]) => buildEmailHtml({ ...shared, bodyHtml: markdownToHtml(issue.bodyMarkdown, baseUrl), banner: previewBanner({ issueDate, skipUrl, previewUrl, alreadySent: out, warnings, blocked, last }) })
  const kb = tooLong(render([]))
  const html = render(kb ? [`This issue is ${kb} KB. Gmail cuts emails off at about 100 KB, which would hide the unsubscribe link. Shorten it.`] : [])
  const text = `${out ? `This is what went out on ${issueDate}.` : `Preview for ${issueDate}. ${sendTimeNote(issueDate, new Date(), blocked, last)}${blocked ? '' : `\nSkip this send: ${skipUrl}`}`}\nDashboard: ${previewUrl}\n\n${buildEmailText({ ...shared, bodyText: markdownToText(issue.bodyMarkdown, baseUrl) })}`
  // mailOwner throws when Resend refuses. The line below arms the 7 AM job, so it must never run after a refusal.
  const started = Date.now()
  await mailOwner(s, { to, subject: `[Preview ${issueDate}] ${issue.subject}`, html, text })
  const marked = await db.update(drafts).set({ previewSentAt: new Date() })
    .where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, 'en'), eq(drafts.bodyMarkdown, issue.bodyMarkdown), sql`COALESCE(NULLIF(${drafts.subject}, ''), ${issue.subject}) = ${issue.subject}`))
    .returning({ id: drafts.id })
  // An address Resend has blocked bounces at once, sometimes before the line above.
  const bounce = readOwnerMail(await loadSettings())
  if (bounce?.kind === 'bounced' && Date.parse(bounce.at) > started - 5_000) {
    await db.update(drafts).set({ previewSentAt: null }).where(inArray(drafts.id, marked.map(m => m.id)))
    return { to, current: false }
  }
  return { to, current: marked.length > 0 }
}

/**
 * A mail to the owner came back, so a preview that was accepted never arrived
 * and can't be what lets an issue out. An inbox that is gone (`gone`) had none
 * of them. Otherwise only the mail that bounced counts, going by its subject.
 */
export async function ownerBounced(mail: { address: string; at: Date; subject?: string; reason: string; gone: boolean }): Promise<void> {
  const today = getIssueDate(), day = /^\[Preview (\d{4}-\d{2}-\d{2})\]/.exec(mail.subject ?? '')?.[1]
  // First, because a preview may be on its way back from Resend at this moment (see sendOwnerPreview).
  await noteOwnerMail({ kind: 'bounced', at: mail.at.toISOString(), address: mail.address, reason: mail.reason })
  const undone = day || mail.gone || !mail.subject ? await db.update(drafts).set({ previewSentAt: null })
    .where(and(eq(drafts.language, 'en'), isNotNull(drafts.previewSentAt), day && !mail.gone ? eq(drafts.issueDate, day) : gte(drafts.issueDate, today))).returning({ day: drafts.issueDate }) : []
  await logRun({ job: 'webhook', issueDate: day ?? today, status: 'error', message: `Your own inbox sent back ${day ? `the preview for ${formatIssueDate(day)}` : 'a mail to you'}: ${mail.reason}${undone.length ? ' The issue is held until a preview reaches you.' : ''}` })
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
  const decision = evaluateSend({ settings: s, issueDate: today, draft, alreadySent: !!await sentOn(today) })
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
