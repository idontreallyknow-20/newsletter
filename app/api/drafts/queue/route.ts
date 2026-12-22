export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { cronAuthorized, loadSettings } from '@/lib/cron'
import { draftFor, openDays, placeAiChinese, placeAiDraft, sentOn } from '@/lib/drafts'
import { ensureSchema } from '@/lib/ensure-schema'

/**
 * Queue an issue from outside the dashboard (a Claude Routine, a script).
 * Bearer CRON_SECRET. It is an AI draft for `issueDate`, or for the next
 * morning without an issue. The preview job mails it to the owner before
 * anything is sent. What the owner wrote for that day stays.
 */
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  let body: { subject?: string; previewText?: string; bodyMarkdown?: string; language?: string; issueDate?: string }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'Body must be JSON' }, { status: 400 }) }

  const subject = (body.subject || '').trim().slice(0, 200)
  const bodyMarkdown = (body.bodyMarkdown || '').replace(/—|–/g, ', ').trim()
  const language = body.language === 'zh' ? 'zh' : 'en'
  if (!subject || bodyMarkdown.length < 200) {
    return NextResponse.json({ error: 'subject and a bodyMarkdown of at least 200 characters are required' }, { status: 400 })
  }
  const previewText = (body.previewText || bodyMarkdown.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#')) || '')
    .replace(/[*_`]/g, '').slice(0, 140)

  try {
    await ensureSchema()
    const issueDate = /^\d{4}-\d{2}-\d{2}$/.test(body.issueDate ?? '') ? body.issueDate! : (await openDays(await loadSettings(), new Date(), 1))[0]
    if (!issueDate) return NextResponse.json({ error: 'The schedule has no send days. Pass issueDate.' }, { status: 400 })
    if (await sentOn(issueDate)) return NextResponse.json({ error: 'already_sent', issueDate }, { status: 409 })
    const words = { subject, previewText, bodyMarkdown }
    const placed = language === 'en' ? await placeAiDraft(issueDate, words, null) : await placeAiChinese(issueDate, words, (await draftFor(issueDate, 'en'))?.bodyMarkdown ?? null)
    if (!placed) return NextResponse.json({ error: 'owner_wrote_it', issueDate }, { status: 409 })
    return NextResponse.json({ ok: true, id: (await draftFor(issueDate, language))?.id, issueDate, language, subject, words: bodyMarkdown.split(/\s+/).length })
  } catch {
    return NextResponse.json({ error: 'Failed to save draft' }, { status: 500 })
  }
}
