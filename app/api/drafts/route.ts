export const maxDuration = 60

import { NextResponse } from 'next/server'
import { desc } from 'drizzle-orm'
import { db } from '@/lib/db'
import { writer } from '@/lib/byline'
import { errorMessage, loadSettings } from '@/lib/cron'
import { nextFreeDay, saveDraft, type Language, type Refused } from '@/lib/drafts'
import { ensureSchema } from '@/lib/ensure-schema'
import { previewLate } from '@/lib/preview'
import { isDay, rowId } from '@/lib/run'
import { drafts } from '@/lib/schema'
import { adminOnly } from '@/lib/admin-only'

/** The newest drafts, without their text. Open one with /api/drafts/<id>. */
export async function GET() {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    await ensureSchema()
    const rows = await db.select({ id: drafts.id, subject: drafts.subject, language: drafts.language, issueDate: drafts.issueDate, updatedAt: drafts.updatedAt, writtenBy: drafts.writtenBy, usedAt: drafts.usedAt })
      .from(drafts).orderBy(desc(drafts.updatedAt)).limit(30)
    return NextResponse.json(rows)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch drafts' }, { status: 500 })
  }
}

const string = (v: unknown) => typeof v === 'string' ? v : null

/**
 * Save a draft. With `issueDate` it becomes that morning's issue: you get a
 * copy, and it goes out at 7:00. Without one it waits until you send it.
 * `base` is the updatedAt of the version it was typed on. When something newer
 * or something else is there, nothing is saved and the answer (409) says what
 * is there; `replace: true` means the owner saw that and wants theirs anyway.
 * `again` is the same for a day given to a draft that went out already, or to the
 * same story as an issue of the last week. `preview: false` is for a save that
 * Send now follows straight away.
 */
export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const body = await req.json().catch(() => null)
    if (typeof body !== 'object' || body === null) return NextResponse.json({ error: 'Body must be a JSON object' }, { status: 400 })
    if ((body.id && !rowId(body.id)) || (body.issueDate && !isDay(body.issueDate))) return NextResponse.json({ error: 'There’s no such day or draft, so nothing was saved.' }, { status: 400 })
    await ensureSchema()
    const base = typeof body.base === 'string' ? new Date(body.base) : null
    const saved = await saveDraft({
      id: rowId(body.id), language: body.language === 'zh' ? 'zh' : 'en',
      issueDate: body.issueDate || null,
      words: { subject: string(body.subject), previewText: string(body.previewText), bodyMarkdown: string(body.bodyMarkdown) },
      writtenBy: body.writtenBy === undefined ? undefined : writer(body.writtenBy),
      base: base && !isNaN(base.getTime()) ? base : null, replace: body.replace === true, again: body.again, sending: body.preview === false,
    })
    const s = await loadSettings()
    if (!saved.ok) return NextResponse.json(await refusal(saved, s, body.language === 'zh' ? 'zh' : 'en'), { status: saved.code === 'gone' ? 404 : 409 })
    return NextResponse.json({ ...saved.row, unskipped: saved.unskipped, ...(body.preview === false ? {} : await previewLate(s, saved.row)) }, { status: saved.created ? 201 : 200 })
  } catch (err) {
    console.error('[drafts] save failed:', errorMessage(err))
    return NextResponse.json({ error: 'Failed to save draft' }, { status: 500 })
  }
}

/** What the Write page needs to offer a way on: what is there, and the next free morning. */
async function refusal({ code, error, there, before }: Refused, s: Record<string, string>, language: Language) {
  return {
    error, code, before, next: await nextFreeDay(s, language),
    there: there && { id: there.id, subject: there.subject, issueDate: there.issueDate, writtenBy: there.writtenBy, updatedAt: there.updatedAt },
  }
}
