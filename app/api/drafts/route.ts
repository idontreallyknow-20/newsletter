import { NextResponse } from 'next/server'
import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { writer } from '@/lib/byline'
import { drafts } from '@/lib/schema'

/** The newest drafts, without their text. Open one with /api/drafts/<id>. */
export async function GET() {
  try {
    const rows = await db.select({ id: drafts.id, subject: drafts.subject, language: drafts.language, issueDate: drafts.issueDate, updatedAt: drafts.updatedAt })
      .from(drafts).orderBy(desc(drafts.updatedAt)).limit(30)
    return NextResponse.json(rows)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch drafts' }, { status: 500 })
  }
}

const string = (v: unknown) => typeof v === 'string' ? v : null

/**
 * Save a draft. With `issueDate`, it becomes that morning's issue: the preview
 * job mails it to the owner and it goes out at 7:00 like any other. One day has
 * one draft per language, so a second one for the same day replaces the first.
 * When the owner's own issue replaces an AI draft, the Chinese edition of the
 * old story is set aside, or Chinese readers would get a different issue.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null)
    if (typeof body !== 'object' || body === null) return NextResponse.json({ error: 'Body must be a JSON object' }, { status: 400 })
    const text = { subject: string(body.subject), previewText: string(body.previewText), bodyMarkdown: string(body.bodyMarkdown) }
    const language = body.language === 'zh' ? 'zh' : 'en'
    let id = Number.isInteger(body.id) ? body.id as number : null
    const issueDate = typeof body.issueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.issueDate) ? body.issueDate as string : null
    if (id === null && issueDate) {
      const [there] = await db.select({ id: drafts.id }).from(drafts).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, language))).limit(1)
      id = there?.id ?? null
    }
    const writtenBy = body.writtenBy === undefined ? undefined : writer(body.writtenBy)
    if (id !== null) {
      const [before] = await db.select().from(drafts).where(eq(drafts.id, id)).limit(1)
      if (before?.issueDate && language === 'en' && before.bodyMarkdown && writtenBy === 'owner' && before.writtenBy !== 'owner') {
        await db.update(drafts).set({ skippedAt: new Date() }).where(and(eq(drafts.issueDate, before.issueDate), eq(drafts.language, 'zh')))
      }
      const [row] = await db.update(drafts).set({ ...text, writtenBy, ...(language === 'zh' ? { skippedAt: null } : {}), updatedAt: new Date() }).where(eq(drafts.id, id)).returning()
      return row ? NextResponse.json(row) : NextResponse.json({ error: 'That draft was deleted. Save it again as a new one.' }, { status: 404 })
    }
    const [row] = await db.insert(drafts).values({ ...text, language, issueDate, writtenBy: writtenBy ?? 'owner' }).returning()
    return NextResponse.json(row, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Failed to save draft' }, { status: 500 })
  }
}
