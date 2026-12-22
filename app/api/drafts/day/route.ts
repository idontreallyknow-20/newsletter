export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { usable } from '@/lib/byline'
import { errorMessage, loadSettings } from '@/lib/cron'
import { draftFor, openDays, sentOn } from '@/lib/drafts'
import { ensureSchema } from '@/lib/ensure-schema'
import { getIssueDate, isSendDay, runsLeft, weeklyDay } from '@/lib/schedule'
import { drafts, type Draft } from '@/lib/schema'

export interface OpenedDraft {
  date: string | null; draft: Draft | null; days: string[]; today: string; runsLeft: boolean
  /** Will this day's issue go out without a press? */
  auto: boolean
  sent: { subject: string; sentAt: string; readers: number | null; status: string; writtenBy: string | null } | null
  english: boolean; chinese: 'none' | 'ready' | 'stale'
}

/**
 * Everything the Write page needs to open. ?draft=<id> opens that one,
 * ?date=YYYY-MM-DD that day's, ?date=none a draft with no day, and with
 * neither it opens the next morning an issue can still go out.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, language = q.get('language') === 'zh' ? 'zh' : 'en'
  try {
    await ensureSchema()
    const s = await loadSettings(), days = await openDays(s)
    const id = Number(q.get('draft')), asked = q.get('date') ?? 'next'
    const opened = Number.isInteger(id) && id > 0 ? (await db.select().from(drafts).where(eq(drafts.id, id)).limit(1))[0] : null
    if (opened === undefined) return NextResponse.json({ error: 'That draft was deleted.' }, { status: 404 })
    const date = opened ? opened.issueDate : /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : asked === 'none' ? null : days[0] ?? null
    const [draft, en, zh, sent] = await Promise.all([
      opened ?? (date ? draftFor(date, language) : null),
      date ? draftFor(date, 'en') : null, date ? draftFor(date, 'zh') : null, date ? sentOn(date) : null,
    ])
    return NextResponse.json({
      date, draft, days, today: getIssueDate(), runsLeft: runsLeft(), auto: s.autosend_enabled === 'true' && isSendDay(s.schedule_frequency, date ?? days[0] ?? getIssueDate(), weeklyDay(s)),
      sent: sent && { subject: sent.subject, sentAt: sent.sentAt, readers: sent.recipientCount, status: sent.status, writtenBy: sent.writtenBy },
      /** The other edition of the same day. */
      english: !!en?.bodyMarkdown,
      chinese: !zh?.bodyMarkdown ? 'none' : usable(zh, en?.bodyMarkdown) ? 'ready' : 'stale',
    })
  } catch (err) {
    console.error('[drafts] open failed:', errorMessage(err))
    return NextResponse.json({ error: 'Couldn’t load the draft' }, { status: 500 })
  }
}
