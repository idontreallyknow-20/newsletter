export const maxDuration = 60

import { NextResponse } from 'next/server'
import { and, count, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sentEmails, subscribers } from '@/lib/schema'
import { getIssueDate } from '@/lib/schedule'
import { subscriberFrequenciesFor } from '@/lib/preferences'
import { ensureSchema } from '@/lib/ensure-schema'
import { errorMessage, loadSettings, logRun, mailSender } from '@/lib/cron'
import { MissingSecretError, signingSecret } from '@/lib/secret'
import { createIssue, deliverIssue, findIssue, sendKeyFor } from '@/lib/send-issue'
import { revalidateSite } from '@/lib/revalidate'
import { oneLine } from '@/lib/settings'

const pick = <T extends string>(value: unknown, allowed: readonly T[]): T[] => {
  const chosen = Array.isArray(value) ? allowed.filter(a => value.includes(a)) : []
  return chosen.length ? chosen : [...allowed]
}

const audience = (frequencies: unknown) => Array.from(new Set(pick(frequencies, ['daily', 'weekly'] as const).flatMap(f => subscriberFrequenciesFor(f))))

/** How many readers a send would reach. ?languages=en&frequencies=daily,weekly */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  try {
    const [{ readers }] = await db.select({ readers: count() }).from(subscribers).where(and(
      eq(subscribers.status, 'active'),
      inArray(subscribers.language, pick(q.get('languages')?.split(','), ['en', 'zh'] as const)),
      inArray(subscribers.frequency, audience(q.get('frequencies')?.split(','))),
    ))
    return NextResponse.json({ readers })
  } catch {
    return NextResponse.json({ error: 'Could not count the readers' }, { status: 500 })
  }
}

/** Send from Compose. The same issue pressed twice on one day is one send. */
export async function POST(req: Request) {
  const deadline = Date.now() + 52_000
  try {
    const body = await req.json().catch(() => null)
    const subject = oneLine(body?.subject, 250)
    const bodyMarkdown = typeof body?.bodyMarkdown === 'string' ? body.bodyMarkdown.trim() : ''
    if (!subject || !bodyMarkdown) return NextResponse.json({ error: 'Subject and body are required' }, { status: 400 })
    const previewText = oneLine(body.previewText, 200) || null
    const languages = pick(body.languages, ['en', 'zh'] as const)
    const frequencies = audience(body.frequencies)

    await ensureSchema()
    const s = await loadSettings()
    signingSecret()
    mailSender(s)

    const date = getIssueDate()
    const edition = { subject, previewText, bodyMarkdown }
    const zhOnly = languages.length === 1 && languages[0] === 'zh'
    const sendKey = sendKeyFor({ date, subject, body: bodyMarkdown, frequencies, languages })
    const created = await createIssue({ sendKey, date, en: edition, zh: zhOnly ? edition : null, frequencies, languages })

    let id: number
    if (created) id = created.id
    else {
      const earlier = await findIssue({ sendKey })
      if (!earlier) return NextResponse.json({ error: 'Send failed' }, { status: 500 })
      if (earlier.status === 'sent') return NextResponse.json({ success: true, alreadySent: true, sent: earlier.recipientCount ?? 0, errors: 0, id: earlier.id })
      id = earlier.id
    }
    if (created && created.readers === 0) {
      // Nobody to send to is not an issue. Do not leave an empty one on the site.
      await db.delete(sentEmails).where(eq(sentEmails.id, id))
      return NextResponse.json({ error: 'No matching subscribers, or everyone who matches already has this issue' }, { status: 400 })
    }

    const report = await deliverIssue(id, s, { deadline })
    if (!report) return NextResponse.json({ error: 'This issue is being sent right now. Give it a minute.' }, { status: 409 })
    await logRun({ job: 'send', issueDate: date, status: report.missed + report.unknown ? 'error' : 'ok', message: `Sent "${subject}" from Compose: ${report.sent} readers have it${report.missed ? `; ${report.missed} not reached` : ''}`, detail: report.errors.length ? report.errors : undefined })
    if (report.sent === 0) return NextResponse.json({ error: `Nothing was sent. ${report.errors[0] ?? ''}`.trim(), ...report }, { status: 502 })
    revalidateSite()
    return NextResponse.json({ success: true, ...report, sent: report.sent, errors: report.missed + report.unknown, messages: report.errors })
  } catch (err) {
    console.error('[send] failed:', errorMessage(err))
    return NextResponse.json({ error: err instanceof MissingSecretError ? err.message : 'Send failed' }, { status: 500 })
  }
}
