export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { aiDrafts, hasText, usable } from '@/lib/byline'
import { errorMessage, loadSettings, senderFrom } from '@/lib/cron'
import { draftFor, openDays, sentBefore, sentOn } from '@/lib/drafts'
import { ensureSchema } from '@/lib/ensure-schema'
import { evaluateSend, getIssueDate, isSendDay, runsLeft, weeklyDay, type SendBlockReason } from '@/lib/schedule'
import { drafts, type Draft } from '@/lib/schema'
import { rowId, isDay } from '@/lib/run'
import { whoHas } from '@/lib/send-issue'
import { isPublished, onSite } from '@/lib/site-copy'
import { adminOnly } from '@/lib/admin-only'

export interface OpenedDraft {
  date: string | null; draft: Draft | null; days: string[]; today: string; runsLeft: boolean
  /** Will this day's issue go out without a press? */
  auto: boolean
  /** The day's issue. 'failed' here means nobody is known to have it and `maybe` readers may. */
  sent: { subject: string; sentAt: string; readers: number | null; maybe: number; status: string; writtenBy: string | null } | null
  /** This edition as the site shows it, when the day's issue is on the site or may get there. No text when it has none in this language. `at` is the last correction. */
  site: { subject: string | null; previewText: string | null; bodyMarkdown: string | null; writtenBy: string | null; at: string | null } | null
  /** A draft with no day, or for a morning that was missed, that went out already or tells the same story as an issue of the last week: when, and to how many. */
  before: { at: string; readers: number | null; running: boolean } | null
  english: boolean; chinese: 'none' | 'ready' | 'stale'
  /** Who wrote the English of this day. The Chinese edition's label names both. */
  englishBy: string | null
  /** What keeps the saved issue of this day from going out, if anything does. */
  blocker: SendBlockReason | null
  /** Do AI drafts go out at all? */
  ai: boolean
  /** From Settings, for the preview beside the text. */
  mail: { newsletterName: string; mailingAddress: string; replies: boolean; siteUrl: string }
}

/**
 * Everything the Write page needs to open. ?draft=<id> opens that one,
 * ?date=YYYY-MM-DD that day's, ?date=none a draft with no day, and with
 * neither it opens the next morning an issue can still go out.
 */
export async function GET(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  const q = new URL(req.url).searchParams, language = q.get('language') === 'zh' ? 'zh' : 'en'
  const id = rowId(q.get('draft')), asked = q.get('date')
  if ((q.has('draft') && !id) || (asked && asked !== 'none' && !isDay(asked))) return NextResponse.json({ error: 'There’s no such day or draft.' }, { status: 400 })
  try {
    await ensureSchema()
    const s = await loadSettings(), days = await openDays(s)
    const opened = id ? (await db.select().from(drafts).where(eq(drafts.id, id)).limit(1))[0] : null
    if (opened === undefined) return NextResponse.json({ error: 'That draft was deleted.' }, { status: 404 })
    const date = opened ? opened.issueDate : asked === 'none' ? null : asked || (days[0] ?? null)
    const [draft, en, zh, sent] = await Promise.all([
      opened ?? (date ? draftFor(date, language) : null),
      date ? draftFor(date, 'en') : null, date ? draftFor(date, 'zh') : null, date ? sentOn(date) : null,
    ])
    const { newsletterName, mailingAddress, replyTo, baseUrl } = senderFrom(s)
    const decision = date ? evaluateSend({ settings: s, issueDate: date, draft: en, alreadySent: !!sent, now: new Date() }) : null
    return NextResponse.json({
      blocker: decision && !decision.ok ? decision.reason : null, ai: aiDrafts(s), englishBy: hasText(en?.bodyMarkdown) ? en!.writtenBy : null,
      mail: { newsletterName, mailingAddress, replies: !!replyTo, siteUrl: baseUrl },
      date, draft, days, today: getIssueDate(), runsLeft: runsLeft(), auto: s.autosend_enabled === 'true' && isSendDay(s.schedule_frequency, date ?? days[0] ?? getIssueDate(), weeklyDay(s)),
      sent: sent && { subject: sent.subject, sentAt: sent.sentAt, readers: sent.recipientCount, maybe: (await whoHas(sent)).maybe, status: sent.status, writtenBy: sent.writtenBy },
      site: sent && (isPublished(sent) || (sent.status === 'failed' && sent.slug)) ? onSite(sent, language) : null,
      before: draft && await sentBefore(date && date < getIssueDate() && !sent ? { ...draft, issueDate: null, sentId: null, usedAt: null } : draft),
      /** The other edition of the same day. */
      english: hasText(en?.bodyMarkdown),
      chinese: !hasText(zh?.bodyMarkdown) ? 'none' : usable(zh, en?.bodyMarkdown) ? 'ready' : 'stale',
    })
  } catch (err) {
    console.error('[drafts] open failed:', errorMessage(err))
    return NextResponse.json({ error: 'Couldn’t load the draft' }, { status: 500 })
  }
}
