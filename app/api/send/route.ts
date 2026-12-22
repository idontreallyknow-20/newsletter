export const maxDuration = 60

import { NextResponse } from 'next/server'
import { and, count, eq, inArray } from 'drizzle-orm'
import { onTheList } from '@/lib/address'
import { db } from '@/lib/db'
import { hasText, usable, writer } from '@/lib/byline'
import { draftFor, knows, markUsed, saveDraft, sentBefore, setStopped, wentOut, type Before } from '@/lib/drafts'
import { drafts, sentEmails, subscribers, type Draft } from '@/lib/schema'
import { getIssueDate, recipientFrequenciesFor } from '@/lib/schedule'
import { subscriberFrequenciesFor } from '@/lib/preferences'
import { ensureSchema } from '@/lib/ensure-schema'
import { errorMessage, loadSettings, logRun, mailSender, senderFrom } from '@/lib/cron'
import { MissingSecretError, signingSecret } from '@/lib/secret'
import { createIssue, deliverIssue, findIssue, reviseUnsent, sameIssue, sameText, sendKeyFor, type Edition, type Report } from '@/lib/send-issue'
import { isDay, rowId } from '@/lib/run'
import { revalidateSite } from '@/lib/revalidate'
import { oneLine } from '@/lib/settings'
import { adminOnly } from '@/lib/admin-only'

const pick = <T extends string>(value: unknown, allowed: readonly T[]): T[] => {
  const chosen = Array.isArray(value) ? allowed.filter(a => value.includes(a)) : []
  return chosen.length ? chosen : [...allowed]
}

const audience = (frequencies: unknown) => Array.from(new Set(pick(frequencies, ['daily', 'weekly'] as const).flatMap(f => subscriberFrequenciesFor(f))))

/** How many readers a send would reach. ?languages=en&frequencies=daily,weekly, or ?date=YYYY-MM-DD (or today) for that day's issue. */
export async function GET(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  const q = new URL(req.url).searchParams
  try {
    const asked = q.get('date'), day = asked === 'today' ? getIssueDate() : asked
    if (day && !isDay(day)) return no('There’s no such day.', 400)
    const [{ readers }] = await db.select({ readers: count() }).from(subscribers).where(and(
      onTheList('subscribers'),
      inArray(subscribers.language, pick(q.get('languages')?.split(','), ['en', 'zh'] as const)),
      inArray(subscribers.frequency, day ? recipientFrequenciesFor(await loadSettings(), day) : audience(q.get('frequencies')?.split(','))),
    ))
    return NextResponse.json({ readers })
  } catch {
    return NextResponse.json({ error: 'Could not count the readers' }, { status: 500 })
  }
}

const no = (error: string, status: number, code?: string) => NextResponse.json({ error, code }, { status })
const asks = (before: Before) => NextResponse.json({ error: `${wentOut(before)} Nothing was sent now.`, code: 'went_out', before }, { status: 409 })

/**
 * Send from Write. What goes out is what is saved: with `draftId` it is that
 * draft, with text for today it is saved first. The same issue pressed twice
 * is one send. Today's draft is today's daily issue, sent by hand instead of
 * by the morning job: same readers, same place in the archive, both editions.
 * The draft of a morning that was missed goes out as the issue of that day.
 * A draft that went out before is refused until `again` holds the time of that
 * send, which is how the page says that the owner was told.
 */
export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  const deadline = Date.now() + 52_000
  try {
    const body = await req.json().catch(() => null)
    const text = { subject: oneLine(body?.subject, 250), bodyMarkdown: typeof body?.bodyMarkdown === 'string' ? body.bodyMarkdown.trim() : '', previewText: oneLine(body?.previewText, 200) || null }
    const today = getIssueDate()
    await ensureSchema()
    let draft: Draft | null = null
    if (body?.draftId) {
      if (!rowId(body.draftId)) return no('There’s no such draft.', 400)
      draft = (await db.select().from(drafts).where(eq(drafts.id, body.draftId)).limit(1))[0] ?? null
      if (!draft) return no('That draft was deleted. Save it again as a new one.', 404, 'gone')
      if (typeof body.base === 'string' && Date.parse(body.base) !== draft.updatedAt.getTime()) return no('This draft changed after you opened it. Nothing was sent.', 409, 'changed')
    }
    if (draft ? !draft.bodyMarkdown?.trim() || !(draft.subject?.trim()) : !text.subject || !text.bodyMarkdown) return no('Subject and body are required', 400)
    const day = draft ? draft.issueDate : body.issueDate, late = !!draft?.issueDate && draft.issueDate < today, daily = late || day === today
    if (day && !daily) return no('Only today’s issue, or one from a morning that was missed, can be sent by hand. The others go out on their morning.', 400)
    const date: string = daily ? day : today, theIssue = late ? 'The issue for that day' : 'Today’s issue'

    const s = await loadSettings()
    signingSecret()
    mailSender(s)

    let id: number
    if (daily) {
      const out = await findIssue({ issueDate: date }), open = out && out.status !== 'failed'
      if (!draft && !open) {
        const saved = await saveDraft({ language: 'en', issueDate: date, words: text, writtenBy: writer(body.writtenBy) })
        if (!saved.ok) return no(`${saved.error} Nothing was sent.`, 409, saved.code)
      }
      const row = draft?.language === 'en' ? draft : await draftFor(date, 'en'), wanted = !draft && open ? text : row
      if (!hasText(row?.bodyMarkdown) && !open) return no(`Write the English issue for ${late ? 'that day' : 'today'} first. Both editions go out together.`, 400)
      if (out && open) {
        // The day has its issue. Pressing again finishes that one, and never passes another text off as it.
        if (wanted && !sameText(out, { subject: wanted.subject ?? '', bodyMarkdown: wanted.bodyMarkdown })) {
          return no(`${theIssue} already went out: “${out.subject}”. A day has one issue, so nothing was sent. Save yours for another day.`, 409, 'day_sent')
        }
        if (out.status === 'sent' || out.status === 'archived') return NextResponse.json({ success: true, alreadySent: true, sent: out.recipientCount ?? 0, errors: 0, id: out.id })
        id = out.id
      } else {
        // What was missed may have gone out since, on another day or by hand, with a correction in it.
        const since = late ? await sentBefore({ ...draft!, issueDate: null, sentId: null, usedAt: null, bodyMarkdown: row!.bodyMarkdown }) : null
        if (since && !knows(body.again, since)) return asks(since)
        const en: Edition = { subject: row!.subject || senderFrom(s).newsletterName, previewText: row!.previewText, bodyMarkdown: row!.bodyMarkdown!, writtenBy: row!.writtenBy }
        const chinese = usable(await draftFor(date, 'zh'), en.bodyMarkdown)
        const zh: Edition | null = chinese && { subject: chinese.subject || en.subject, previewText: chinese.previewText, bodyMarkdown: chinese.bodyMarkdown!, writtenBy: chinese.writtenBy }
        if (out) {
          // The first try reached nobody. Send what is saved now, unless someone may have the old one.
          if (out.lockUntil && out.lockUntil > new Date()) return no('This issue is being sent right now. Give it a minute.', 409)
          if (!sameIssue(out, en, zh) && !await reviseUnsent(out.id, en, zh)) return no(`An earlier version, “${out.subject}”, may have reached some readers. Send it to those who missed it from Today instead.`, 409, 'day_sent')
          id = out.id
        } else {
          const created = await createIssue({ issueDate: date, date, en, zh, frequencies: recipientFrequenciesFor(s, date), languages: ['en', 'zh'] })
          if (!created) return no('This issue is being sent right now. Give it a minute.', 409)
          if (created.readers === 0) return nobody(created.id)
          id = created.id
        }
        revalidateSite()
      }
      // Sending it by hand is the answer to "stop this day". Left on, the stop would keep the later runs from finishing the job.
      await setStopped(date, false)
    } else {
      const edition: Edition = draft ? { subject: draft.subject!, previewText: draft.previewText, bodyMarkdown: draft.bodyMarkdown!, writtenBy: draft.writtenBy } : { ...text, writtenBy: writer(body.writtenBy) }
      const languages = pick(body.languages, ['en', 'zh'] as const), frequencies = audience(body.frequencies)
      const sendKey = sendKeyFor({ date, subject: edition.subject, body: edition.bodyMarkdown.trim(), frequencies, languages })
      // Another text of a draft that is out already mails the same people twice, so that takes a yes from someone who was told.
      const before = draft && !await findIssue({ sendKey }) ? await sentBefore(draft) : null
      if (before?.running) return no('This issue is being sent right now. Give it a minute.', 409)
      if (before && !knows(body.again, before)) return asks(before)
      const created = await createIssue({ sendKey, date, en: edition, zh: languages.join() === 'zh' ? edition : null, frequencies, languages })
      if (created?.readers === 0) return nobody(created.id)
      if (created && draft) await db.update(drafts).set({ sentId: created.id }).where(eq(drafts.id, draft.id))
      const earlier = created ? null : await findIssue({ sendKey })
      if (!created && !earlier) return no('Send failed', 500)
      if (earlier?.status === 'sent' || earlier?.status === 'archived') return NextResponse.json({ success: true, alreadySent: true, sent: earlier.recipientCount ?? 0, errors: 0, id: earlier.id })
      id = created?.id ?? earlier!.id
    }

    const subject = (await findIssue({ id }))?.subject ?? text.subject
    const report = await deliverIssue(id, s, { deadline, byHand: true })
    if (!report) return NextResponse.json({ error: 'This issue is being sent right now. Give it a minute.' }, { status: 409 })
    if (report.noRecord) return no(report.errors[0], 409)
    await logRun({ job: 'send', issueDate: date, status: report.missed + report.unknown ? 'error' : 'ok', message: `Sent "${subject}" from Write: ${report.sent} readers have it${report.missed ? `; ${report.missed} not reached` : ''}${report.unknown ? `; ${report.unknown} may have it, no answer came back` : ''}`, detail: report.errors.length ? report.errors : undefined })
    // Used means it left the building, even if some still wait for it.
    if (report.sent + report.unknown > 0) await (daily ? markUsed(date) : draft ? db.update(drafts).set({ usedAt: new Date(), sentId: id }).where(eq(drafts.id, draft.id)) : null)
    // A second send that reached nobody doesn't hide the one that did.
    else if (draft?.sentId && !daily) await db.update(drafts).set({ sentId: draft.sentId }).where(eq(drafts.id, draft.id))
    if (report.sent === 0) return NextResponse.json({ error: report.asking ? `No answer came back from the mail service, so ${report.unknown} ${report.unknown === 1 ? 'reader' : 'readers'} may have it already. ${report.missed ? `${report.missed} did not get it. ` : ''}Press again to ask once more. Nobody gets it twice.` : `Nothing was sent. ${report.errors[0] ?? whyNot(report)}`, ...report }, { status: 502 })
    revalidateSite()
    return NextResponse.json({ success: true, ...report, sent: report.sent, errors: report.missed + report.unknown, messages: report.errors })
  } catch (err) {
    console.error('[send] failed:', errorMessage(err))
    return NextResponse.json({ error: err instanceof MissingSecretError ? err.message : 'Send failed' }, { status: 500 })
  }
}

/** A send that reached nobody and has no error to show still has a reason. */
const whyNot = (r: Report) => r.stopped ? 'You stopped it.' : r.unknown ? `The mail service never answered earlier, so ${r.unknown} may have it already. They aren’t sent it again.`
  : r.missed ? 'It ran out of time before the first batch. Press Send now again.' : 'Everyone it was for has left the list or has this text already.'

/** Nobody to send to is not an issue. Do not leave an empty one on the site. */
async function nobody(id: number) {
  await db.delete(sentEmails).where(eq(sentEmails.id, id))
  return no('No matching subscribers, or everyone who matches already has this issue', 400)
}
