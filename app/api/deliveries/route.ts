export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliveries } from '@/lib/schema'
import { ensureSchema } from '@/lib/ensure-schema'
import { isErased } from '@/lib/erase'
import { isDay, rowId } from '@/lib/run'
import { deliveryCounts, findIssue } from '@/lib/send-issue'
import { adminOnly } from '@/lib/admin-only'

/** Who got one issue and who did not. ?issueDate=YYYY-MM-DD or ?id=. Dashboard only (middleware). */
export async function GET(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  const q = new URL(req.url).searchParams
  const id = rowId(q.get('id')) ?? undefined, issueDate = q.get('issueDate') ?? undefined
  if ((q.has('id') && !id) || (issueDate && !isDay(issueDate))) return NextResponse.json({ error: 'There’s no such day or issue' }, { status: 400 })
  try {
    await ensureSchema()
    const issue = id !== undefined || issueDate ? await findIssue({ id, issueDate }) : null
    if (!issue) return NextResponse.json({ error: 'No issue was sent for that date' }, { status: 404 })
    const [counts, missed] = await Promise.all([
      deliveryCounts(issue.id),
      db.select({ email: deliveries.email, language: deliveries.language, status: deliveries.status, error: deliveries.error, attempts: deliveries.attempts })
        .from(deliveries).where(and(eq(deliveries.sentEmailId, issue.id), inArray(deliveries.status, ['queued', 'sending', 'failed']))).orderBy(deliveries.id).limit(100),
    ])
    return NextResponse.json({ id: issue.id, issueDate: issue.issueDate, subject: issue.subject, slug: issue.slug, status: issue.status, sentAt: issue.sentAt, counts, missed: missed.map(r => ({ ...r, email: isErased(r.email) ? 'Someone you erased' : r.email })) })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch deliveries' }, { status: 500 })
  }
}
