import { NextResponse } from 'next/server'
import { writer } from '@/lib/byline'
import { errorMessage } from '@/lib/cron'
import { ensureSchema } from '@/lib/ensure-schema'
import { revalidateSite } from '@/lib/revalidate'
import { isDay } from '@/lib/run'
import { closeDead } from '@/lib/send-issue'
import { oneLine } from '@/lib/settings'
import { fixOnSite } from '@/lib/site-copy'
import { adminOnly } from '@/lib/admin-only'

/**
 * "Fix it on the site": correct one edition of an issue that went out, on the
 * site only. Nobody gets mail, and what readers were mailed stays on record.
 * Body: { issueDate, language, subject, previewText, bodyMarkdown, writtenBy?, base }.
 */
export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const body = await req.json().catch(() => null)
    const words = { subject: oneLine(body?.subject, 250), previewText: oneLine(body?.previewText, 200) || null, bodyMarkdown: typeof body?.bodyMarkdown === 'string' ? body.bodyMarkdown.trim() : '' }
    if (!isDay(body?.issueDate)) return NextResponse.json({ error: 'issueDate (YYYY-MM-DD) is required' }, { status: 400 })
    if (!words.subject || !words.bodyMarkdown) return NextResponse.json({ error: 'The page needs a subject and a text. Nothing was changed.' }, { status: 400 })
    await ensureSchema()
    await closeDead()
    const fixed = await fixOnSite({ issueDate: body.issueDate, language: body.language === 'zh' ? 'zh' : 'en', words, writtenBy: body.writtenBy === undefined ? undefined : writer(body.writtenBy), base: typeof body.base === 'string' ? body.base : null })
    if (!fixed.ok) return NextResponse.json({ error: fixed.error, code: fixed.code }, { status: 409 })
    revalidateSite(fixed.slug)
    return NextResponse.json({ success: true, slug: fixed.slug })
  } catch (err) {
    console.error('[history/fix] failed:', errorMessage(err))
    return NextResponse.json({ error: 'Couldn’t change the page' }, { status: 500 })
  }
}
