import { NextResponse } from 'next/server'
import { notInArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sentEmails } from '@/lib/schema'
import { closeDead } from '@/lib/send-issue'
import { adminOnly } from '@/lib/admin-only'

/**
 * Archive every sent issue. Archived issues stop resolving at /issues/<slug>.
 * One that reached nobody is not on the site, and the next run may still send it.
 */
export async function POST() {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    await closeDead()
    const rows = await db.update(sentEmails).set({ status: 'archived' }).where(notInArray(sentEmails.status, ['archived', 'failed'])).returning({ id: sentEmails.id })
    return NextResponse.json({ success: true, archived: rows.length })
  } catch {
    return NextResponse.json({ error: 'Failed to archive issues' }, { status: 500 })
  }
}
