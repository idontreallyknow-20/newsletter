export const dynamic = 'force-dynamic'
export const maxDuration = 60

import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { and, desc, eq, inArray, isNotNull, isNull, like } from 'drizzle-orm'
import Anthropic from '@anthropic-ai/sdk'
import { db } from '@/lib/db'
import { hasText, usable } from '@/lib/byline'
import { draftFor, markUsed, placeAiChinese, sentOn } from '@/lib/drafts'
import { deliveries, sendLog, subscribers } from '@/lib/schema'
import { isErased } from '@/lib/erase'
import { getIssueDate, anotherRun, evaluateSend, recipientFrequenciesFor, sendWindow, isSendDay, weeklyDay } from '@/lib/schedule'
import { translateIssue } from '@/lib/translate'
import { cronAuthorized, jobRan, loadSettings, senderFrom, mailSender, logRun, notifyOwner, errorMessage } from '@/lib/cron'
import { ensureSchema } from '@/lib/ensure-schema'
import { sendOwnerPreview } from '@/lib/preview'
import { signingSecret } from '@/lib/secret'
import { createIssue, deliverIssue, findIssue, restButton, reviseUnsent, sameIssue, sameText, summarise, whoHas, type Edition, type Report } from '@/lib/send-issue'
import { revalidateSite } from '@/lib/revalidate'
import { cut } from '@/lib/settings'

const BUDGET_MS = 52_000

/**
 * The morning send. Runs three times (see vercel.json) and is safe to run any
 * number of times: the first run after 7:00 sends, later ones only reach
 * readers an earlier one missed.
 */
export async function GET(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const deadline = Date.now() + BUDGET_MS
  const issueDate = getIssueDate()
  const skip = (reason: string) => NextResponse.json({ skipped: true, reason, issueDate })
  let s: Record<string, string> = {}, loaded = false
  try {
    // Idempotent. A deploy that adds a column must not be able to break the morning.
    await ensureSchema()
    await jobRan()
    s = await loadSettings()
    loaded = true

    const window = sendWindow()
    if (window === 'too_early') return skip('too_early') // in winter the first run is at 6; nothing to log

    const [enDraft, zhRow, existing] = await Promise.all([
      draftFor(issueDate, 'en'),
      draftFor(issueDate, 'zh'),
      findIssue({ issueDate }),
    ])

    const zhDraft = usable(zhRow, enDraft?.bodyMarkdown)
    const written: Edition | null = enDraft && hasText(enDraft.bodyMarkdown) ? { subject: enDraft.subject || senderFrom(s).newsletterName, previewText: enDraft.previewText, bodyMarkdown: enDraft.bodyMarkdown, writtenBy: enDraft.writtenBy } : null
    const chinese: Edition | null = zhDraft?.bodyMarkdown ? { subject: zhDraft.subject || written?.subject || cut(zhDraft.bodyMarkdown, 60), previewText: zhDraft.previewText, bodyMarkdown: zhDraft.bodyMarkdown, writtenBy: zhDraft.writtenBy } : null

    // Today's issue is out. Finish it for anyone an earlier run missed.
    if (existing) {
      const unfinished = existing.status === 'sending' || existing.status === 'partial' || existing.status === 'failed'
      if (!unfinished) return skip('already_sent')
      // Some have it: the rest get it too, unless you stopped it.
      let stop: string | null = s.autosend_enabled !== 'true' ? 'autosend_off' : enDraft?.skippedAt ? 'skipped' : null, edited = false
      const unused: Edition[] = []
      if (existing.status === 'failed') {
        // An earlier run reached nobody, so everything is asked again, and if the draft was edited since, the new text is the issue.
        // Unless some may have it: then they and the others only ever get that same text, and what was saved since can't be used.
        const fixed = !!await sentOn(issueDate)
        edited = !fixed && !!written && !sameIssue(existing, written, chinese)
        if (fixed && written && !sameText(existing, written)) unused.push(written)
        if (fixed && chinese && !sameText({ subject: existing.subjectZh ?? '', bodyMarkdown: existing.bodyMarkdownZh }, chinese)) unused.push(chinese)
        const newText = edited && !sameText(existing, written!)
        const decision = evaluateSend({ settings: s, issueDate, draft: enDraft && { ...enDraft, previewSentAt: newText ? enDraft.previewSentAt : new Date() }, alreadySent: false })
        stop = decision.ok ? null : decision.reason
        if (window === 'open' && newText && (decision.ok || stop === 'no_preview')) {
          const held = await waitForPreview(s, issueDate, written!, stop === 'no_preview')
          if (held) return skip(held)
        }
      }
      if (window === 'too_late' && (!stop || stop === 'no_preview')) stop = 'too_late'
      if (stop) {
        await logRun({ job: 'send', issueDate, status: 'skipped', message: stop })
        return skip(stop)
      }
      const revised = edited && await reviseUnsent(existing.id, written!, chinese)
      const report = await deliverIssue(existing.id, s, { deadline })
      if (!report) return skip('already_running')
      if (unused.length && !report.stopped) await notifyOwner(s, `[Daily Brief] Your changes to ${issueDate} weren't mailed`,
        `Some readers may have "${existing.subject}" already, so everyone gets that same text and nobody gets two versions. What was saved since isn't used.\n\nTo put it on the site, open ${senderFrom(s).baseUrl}/compose/en?date=${issueDate}, make the change there and press "Fix it on the site". Nobody gets mail about that.\n\nThis is what was saved:\n\n${unused.map(e => `${e.subject}\n\n${e.bodyMarkdown}`).join('\n\n')}`, `unused-${issueDate}`)
      return await finish(s, issueDate, revised ? written!.subject : existing.subject, report, true, unused.length > 0)
    }

    const decision = evaluateSend({ settings: s, issueDate, draft: enDraft, alreadySent: false })
    if (!decision.ok && decision.reason !== 'no_preview') {
      await logRun({ job: 'send', issueDate, status: 'skipped', message: decision.reason })
      return skip(decision.reason)
    }
    if (window === 'too_late') {
      await logRun({ job: 'send', issueDate, status: 'skipped', message: 'too_late' })
      await notifyOwner(s, `[Daily Brief] Today's issue was held (${issueDate})`,
        `The send job did not run this morning and only started after noon, so "${enDraft?.subject}" was not sent. It will not go out tomorrow either.\n\nTo send it now, open ${senderFrom(s).baseUrl}/compose/en?date=${issueDate} and press Send now.`)
      return skip('too_late')
    }
    const held = await waitForPreview(s, issueDate, written!, !decision.ok)
    if (held) return skip(held)

    // Check everything that could stop the send before the day is claimed.
    signingSecret()
    mailSender(s)
    const en = written!
    const frequencies = recipientFrequenciesFor(s, issueDate)
    const zh = chinese ?? await translateNow(en, frequencies, issueDate)

    // The unique index on issue_date means a second trigger gets nothing back.
    const issue = await createIssue({ issueDate, date: issueDate, en, zh, frequencies, languages: ['en', 'zh'], unlessStopped: true })
    if (!issue) {
      if (await sentOn(issueDate) || !(await draftFor(issueDate, 'en'))?.skippedAt) return skip('already_sent')
      await logRun({ job: 'send', issueDate, status: 'skipped', message: 'skipped' }) // stopped while this run was getting it ready
      return skip('skipped')
    }
    revalidateSite() // the page has to open for the first reader who taps "Read this on the web"
    await markUsed(issueDate)
    const report = issue.readers ? await deliverIssue(issue.id, s, { deadline }) : await summarise(issue.id, { sentNow: 0, errors: [] })
    if (!report) return skip('already_running')
    return await finish(s, issueDate, en.subject, report, false)
  } catch (err) {
    const message = errorMessage(err)
    console.error('[send] failed:', message)
    // Out of the window or not a send day, there is nothing the owner has to fix this morning.
    await logRun({ job: 'send', issueDate, status: 'error', message })
    if (!loaded) {
      // Nobody can say whether an issue was due, and nothing can be written down. The key keeps it at one mail a day.
      if (sendWindow() !== 'too_early') await notifyOwner(s, `[Daily Brief] The database can't be reached (${issueDate})`,
        `The send job couldn't read its settings this morning, so it sent nothing. If an issue was due, readers don't have it yet.\n\nThe runs that are left this morning try again. After that, open ${senderFrom(s).baseUrl}/dashboard once the database is back, and send it from there.\n\nError: ${message}`, `database-${issueDate}`)
    } else if (s.autosend_enabled === 'true' && isSendDay(s.schedule_frequency, issueDate, weeklyDay(s))) {
      const told = `${await soFar(issueDate)}\n\nError: ${message}`
      await notifyOwner(s, `[Daily Brief] Send failed for ${issueDate}`, told, once(issueDate, told))
    }
    return NextResponse.json({ error: 'Send failed', message, issueDate }, { status: 500 })
  }
}

/** The key that keeps a later run from mailing the same alert again, unless it is the last one and something is left to do. */
const once = (issueDate: string, text: string, more = true) => `send-${issueDate}-${anotherRun() || !more ? '' : 'last-'}${createHash('sha256').update(text).digest('hex').slice(0, 32)}`

/** How often two runs may follow each other before the owner has had no time to read the preview. */
const READ_MS = 15 * 60_000

/**
 * The preview never reached the owner, so nobody but the writer has seen this
 * issue. Mail it again now and send nothing in this run: the time until the
 * next one is theirs, to read it and stop it. Vercel can start two runs a
 * minute apart, so a run that comes too soon after that waits as well.
 * Returns why nothing goes out, or null when it may.
 */
async function waitForPreview(s: Record<string, string>, issueDate: string, issue: Edition, missing: boolean): Promise<string | null> {
  const log = await db.select({ message: sendLog.message, at: sendLog.createdAt }).from(sendLog).where(and(eq(sendLog.job, 'send'), eq(sendLog.issueDate, issueDate), inArray(sendLog.message, ['no_preview', TOLD]))).orderBy(desc(sendLog.createdAt))
  const last = !anotherRun(), tried = log.find(r => r.message === 'no_preview'), justNow = !!tried && Date.now() - tried.at.getTime() < READ_MS
  if (!missing && !justNow) return null
  const byHand = `That was the last run of the morning, so it won't go out on its own. To send it, open ${senderFrom(s).baseUrl}/compose/en?date=${issueDate} and press Send now.`
  if (justNow) {
    await logRun({ job: 'send', issueDate, status: 'skipped', message: 'Your preview only just went out, so this run waited' })
    if (last && !missing) await notifyOwner(s, `[Daily Brief] Today's issue was held (${issueDate})`, `Your preview of "${issue.subject}" only reached you a few minutes ago, so it was not sent.\n\n${byHand}`)
    return 'no_preview'
  }
  // Written down before the preview leaves, so another run that starts now waits too.
  await logRun({ job: 'send', issueDate, status: 'skipped', message: 'no_preview' })
  let outcome: string
  try {
    const { to } = await sendOwnerPreview({ settings: s, issueDate, issue, last })
    await logRun({ job: 'generate', issueDate, status: 'ok', message: `Preview sent to ${to} by the send job` })
    outcome = `It was mailed to you again just now. ${last ? byHand : 'The next run this morning sends it, unless you press Skip this send in the preview.'}`
  } catch (err) {
    const message = errorMessage(err)
    await logRun({ job: 'generate', issueDate, status: 'error', message: `The preview could not be sent: ${message}` })
    outcome = `It could not be sent this time either.\n\nError: ${message}\n\n${last ? byHand : `Open ${senderFrom(s).baseUrl}/preview and press "Email me this". If that works, the next run this morning sends it.`}`
  }
  if (!log.some(r => r.message === TOLD) && await notifyOwner(s, `[Daily Brief] Today's issue is on hold (${issueDate})`, `Your preview of "${issue.subject}" never reached you, so nothing has gone out yet. ${outcome}`, `hold-${issueDate}`)) {
    await logRun({ job: 'send', issueDate, status: 'skipped', message: TOLD })
  }
  return 'no_preview'
}
const TOLD = 'Your preview never reached you, so you were told the issue is on hold'

/** After a crash: who has today's issue, as far as anyone can tell. Never throws. */
async function soFar(issueDate: string): Promise<string> {
  try {
    const issue = await findIssue({ issueDate })
    const { have, maybe, left } = issue ? await whoHas(issue) : { have: 0, maybe: 0, left: 0 }
    if (!have && !maybe) return "Today's issue did not go out."
    return `The send stopped partway. ${have} readers have today's issue${maybe ? `, ${maybe} may have it` : ''} and ${left} don't yet. ${anotherRun() ? 'The next run this morning goes on from there.' : `To finish it, press ${restButton(left)} in the dashboard.`} Nobody is mailed twice.`
  } catch { return "The send stopped, and the database can't say who has today's issue. The dashboard shows it once that is back." }
}

/** The generate step may have run out of time for the Chinese edition. */
async function translateNow(en: Edition, frequencies: string[], issueDate: string): Promise<Edition | null> {
  if (!process.env.ANTHROPIC_API_KEY) return null
  const [reader] = await db.select({ id: subscribers.id }).from(subscribers)
    .where(and(eq(subscribers.status, 'active'), eq(subscribers.language, 'zh'), inArray(subscribers.frequency, frequencies))).limit(1)
  if (!reader) return null
  try {
    const zh = await translateIssue(new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }), en.subject, en.bodyMarkdown, 20_000)
    await placeAiChinese(issueDate, zh, en.bodyMarkdown)
    return { ...zh, writtenBy: 'ai' }
  } catch (err) {
    console.error('[send] zh translation failed, sending English to Chinese readers:', errorMessage(err))
    return null
  }
}

async function finish(s: Record<string, string>, issueDate: string, subject: string, r: Report, resumed: boolean, unused = false) {
  const short = r.missed + r.unknown, left = r.missed - r.refused, nobody = !short && !r.sent, people = (n: number) => `${n} ${n === 1 ? 'reader' : 'readers'}`
  // Nobody was asked for in this run, and as many are without it as before. The owner knows, and nothing went wrong now.
  const quiet = resumed && short > 0 && !r.news
  if (r.stopped) {
    await logRun({ job: 'send', issueDate, status: 'skipped', message: `You ${r.stopped === 'skipped' ? 'stopped' : 'turned automatic sending off, which stopped'} "${subject}" while it was going out: ${r.sent} readers have it, ${r.missed} were not mailed${r.unknown ? `, ${r.unknown} may have it` : ''}` })
    revalidateSite()
    return NextResponse.json({ ...r, skipped: true, reason: r.stopped, issueDate, subject })
  }
  if (r.noRecord) {
    // "Missed:" is also what keeps tomorrow's check from telling the owner a second time.
    const message = `Missed: "${subject}" may not have reached everyone. ${r.errors[0]}`
    const [told] = await db.select({ id: sendLog.id }).from(sendLog).where(and(eq(sendLog.issueDate, issueDate), like(sendLog.message, 'Missed:%'))).limit(1)
    if (!told) await notifyOwner(s, `[Daily Brief] ${issueDate} stopped partway`, `${message}\n\nCheck Resend to see who has it.`)
    await logRun({ job: 'send', issueDate, status: 'error', message })
    revalidateSite()
    return NextResponse.json({ ok: false, issueDate, subject, ...r }, { status: 500 })
  }
  const notes = [
    left ? `${left} not reached` : '',
    r.refused ? `${r.refused} ${r.refused === 1 ? 'address' : 'addresses'} refused` : '',
    r.unknown ? `${r.unknown} may have it, no answer came back` : '',
    r.skipped ? `${r.skipped} left out (off the list, or has this text already)` : '',
    unused ? 'what was saved since was not used' : '',
    senderFrom(s).mailingAddress ? '' : 'no mailing address in the footer (Settings)',
  ].filter(Boolean)
  await logRun({
    job: 'send', issueDate, status: quiet ? 'skipped' : short || nobody ? 'error' : 'ok',
    message: `${quiet ? 'Nobody left to try for' : resumed ? 'Finished' : 'Sent'} "${subject}": ${r.sent} readers have it${notes.length ? `; ${notes.join('; ')}` : ''}`,
    detail: r.errors.length ? r.errors : undefined,
  })
  if (short && !quiet) {
    const { baseUrl } = senderFrom(s), one = r.refused === 1, more = left > 0 || r.asking > 0, again = r.sent || r.unknown ? restButton(r.missed) : '"Hold to send it now"'
    const names = r.refused ? (await db.select({ email: deliveries.email }).from(deliveries).where(and(eq(deliveries.sentEmailId, r.id), eq(deliveries.status, 'failed'), eq(deliveries.retryable, false), isNull(deliveries.batchKey))).orderBy(deliveries.id).limit(20).catch(() => [])).filter(d => !isErased(d.email)).map(d => d.email) : []
    // Asked of the record and not of this run, so a later run with the same trouble has the same words for it. What the run saw stands in when the record can't be read.
    const why = (await db.selectDistinct({ error: deliveries.error }).from(deliveries).where(and(eq(deliveries.sentEmailId, r.id), eq(deliveries.status, 'failed'), isNotNull(deliveries.error))).orderBy(deliveries.error).catch(() => r.errors.map(error => ({ error })))).map(d => d.error)
    const about = !r.sent ? r.unknown ? `No answer about ${issueDate}` : `Send failed for ${issueDate}` : !r.missed ? `${people(r.unknown)} may have missed ${issueDate}`
      : left || r.unknown ? `${people(r.missed)} missed ${issueDate}` : `${r.refused} ${one ? 'address was' : 'addresses were'} refused for ${issueDate}`
    const text = [
      r.sent || !r.unknown ? `"${subject}" reached ${people(r.sent)}.` : `"${subject}" was handed to the mail service.`,
      r.unknown ? `The mail service never answered about ${people(r.unknown)}, so they may have it already.` : '',
      left ? `${people(left)} did not get it.` : '',
      r.refused ? `The mail service refused ${r.refused} ${one ? 'address' : 'addresses'}${names.length ? `: ${names.join(', ')}` : ''}${r.refused > names.length && names.length ? ' and more' : ''}. ${one ? "It isn't" : "They aren't"} tried again on ${one ? 'its' : 'their'} own. For a typo, unsubscribe the address in Readers, ${baseUrl}/subscribers, and add the right one.` : '',
    ].filter(Boolean).join(' ') + `${why.length ? `\n\n${why.join('\n')}` : left ? '\n\nThe job ran out of time.' : ''}${!more ? '' : `\n\n${anotherRun() ? `The next run this morning ${left ? 'tries the missed ones again' : 'asks again'}. You can also press` : 'That was the last run of the morning, so nothing more goes out on its own. To try again, press'} ${again} in the dashboard. Nobody is mailed twice.`}`
    await notifyOwner(s, `[Daily Brief] ${about}`, text, once(issueDate, text, more))
  }
  if (nobody) {
    await notifyOwner(s, `[Daily Brief] Nobody was mailed for ${issueDate}`,
      `"${subject}" is on the site, but no reader was mailed. ${r.skipped ? 'Everyone it was for has left the list or has this text already.' : "Nobody on the list gets this day's issue, or they have this text already or an address that was refused."}\n\nThe list is at ${senderFrom(s).baseUrl}/subscribers.`)
  }
  if (r.sentNow || r.status === 'sent') revalidateSite()
  return NextResponse.json({ ok: r.status !== 'failed', issueDate, subject, ...r }, { status: r.status === 'failed' ? 500 : 200 })
}
