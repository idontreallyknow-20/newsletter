import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { sentEmails } from '@/lib/schema'
import { desc, eq, sql } from 'drizzle-orm'
import { getIssueDate } from '@/lib/schedule'
import { loadSettings, senderFrom } from '@/lib/cron'
import { closeDead } from '@/lib/send-issue'

const DEFAULT_LIMIT = 50

/** What was sent, newest first. `today` is the issue of this morning, whatever else was sent since. */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = Math.min(parseInt(searchParams.get('limit') ?? String(DEFAULT_LIMIT), 10), 200)
    const offset = parseInt(searchParams.get('offset') ?? '0', 10)

    await closeDead()
    const [rows, [{ count }], [today], s] = await Promise.all([
      db.select().from(sentEmails).orderBy(desc(sentEmails.sentAt)).limit(limit).offset(offset),
      db.select({ count: sql<number>`count(*)::int` }).from(sentEmails),
      db.select().from(sentEmails).where(eq(sentEmails.issueDate, getIssueDate())).limit(1),
      loadSettings(),
    ])
    const { newsletterName, mailingAddress, replyTo, baseUrl } = senderFrom(s)

    return NextResponse.json({ emails: rows, total: count, limit, offset, today: today ?? null, mail: { newsletterName, mailingAddress, replies: !!replyTo, siteUrl: baseUrl } })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch history' }, { status: 500 })
  }
}
