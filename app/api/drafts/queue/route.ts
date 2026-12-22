export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { cronAuthorized, loadSettings } from '@/lib/cron'
import { draftFor, kept, openDays, placeAiChinese, placeAiDraft, sentOn } from '@/lib/drafts'
import { ensureSchema } from '@/lib/ensure-schema'
import { hasText } from '@/lib/byline'
import { previewLate } from '@/lib/preview'
import { withoutDashes } from '@/lib/queue'
import { isDay } from '@/lib/run'
import { cut } from '@/lib/settings'

/**
 * Queue an issue from outside the dashboard (a Claude Routine, a script).
 * Bearer CRON_SECRET. It is an AI draft for `issueDate`, or for the next
 * morning without an issue. The preview job mails it to the owner before
 * anything is sent. What the owner wrote for that day stays.
 * Chinese comes after the English it translates, and only for an AI draft:
 * nobody here can tell whether it matches a story the owner wrote.
 */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let body: { subject?: string; previewText?: string; bodyMarkdown?: string; language?: string; issueDate?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Body must be JSON' }, { status: 400 }) }

  if (body.issueDate && !isDay(body.issueDate)) return NextResponse.json({ error: 'issueDate must be a real day, YYYY-MM-DD' }, { status: 400 })
  const subject = cut((body.subject || '').trim(), 200)
  const language = body.language === 'zh' ? 'zh' : 'en'
  const bodyMarkdown = (language === 'zh' ? body.bodyMarkdown || '' : withoutDashes(body.bodyMarkdown || '')).trim()
  if (!subject || bodyMarkdown.length < 200) {
    return NextResponse.json({ error: 'subject and a bodyMarkdown of at least 200 characters are required' }, { status: 400 })
  }
  const previewText = cut((body.previewText || bodyMarkdown.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#')) || '').replace(/[*_`]/g, ''), 140)

  try {
    await ensureSchema()
    const s = await loadSettings()
    const issueDate = body.issueDate ? body.issueDate : (await openDays(s, new Date(), 1))[0]
    if (!issueDate) return NextResponse.json({ error: 'The schedule has no send days. Pass issueDate.' }, { status: 400 })
    if (await sentOn(issueDate)) return NextResponse.json({ error: 'already_sent', issueDate }, { status: 409 })
    const words = { subject, previewText, bodyMarkdown }, english = await draftFor(issueDate, 'en')
    if (language === 'zh') {
      if (kept(english)) return NextResponse.json({ error: 'owner_wrote_it', issueDate }, { status: 409 })
      if (!hasText(english?.bodyMarkdown)) return NextResponse.json({ error: 'english_first', message: 'Post the English for this day first. The Chinese goes with it.', issueDate }, { status: 409 })
    }
    const placed = language === 'en' ? await placeAiDraft(issueDate, words, null) : await placeAiChinese(issueDate, words, english!.bodyMarkdown)
    if (!placed) return NextResponse.json({ error: 'owner_wrote_it', issueDate }, { status: 409 })
    const row = await draftFor(issueDate, language)
    // After this morning's preview job nothing else would mail the copy, and the send would be held for it.
    const late = row ? await previewLate(s, row) : {}
    return NextResponse.json({ ok: true, id: row?.id, issueDate, language, subject, words: bodyMarkdown.split(/\s+/).length, ...late })
  } catch {
    return NextResponse.json({ error: 'Failed to save draft' }, { status: 500 })
  }
}
