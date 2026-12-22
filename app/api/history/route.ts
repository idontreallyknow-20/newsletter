import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { sentEmails } from '@/lib/schema'
import { desc, eq, getTableColumns, sql } from 'drizzle-orm'
import { getIssueDate } from '@/lib/schedule'
import { loadSettings, senderFrom } from '@/lib/cron'
import { whole } from '@/lib/run'
import { closeDead } from '@/lib/send-issue'
import { adminOnly } from '@/lib/admin-only'

const DEFAULT_LIMIT = 50
/** Readers a request nobody answered was for, so they may have it. */
const maybe = sql<number>`(SELECT count(*)::int FROM deliveries d WHERE d.sent_email_id = sent_emails.id AND d.status <> 'sent' AND d.batch_key IS NOT NULL)`.mapWith(Number)

/** What was sent, newest first. `today` is the issue of this morning, whatever else was sent since. */
export async function GET(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const { searchParams } = new URL(req.url)
    const limit = whole(searchParams.get('limit'), DEFAULT_LIMIT, 200)
    const offset = whole(searchParams.get('offset'), 0, 1e9)

    await closeDead()
    const [rows, [{ count }], [today], s] = await Promise.all([
      db.select({ ...getTableColumns(sentEmails), maybe }).from(sentEmails).orderBy(desc(sentEmails.sentAt)).limit(limit).offset(offset),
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
