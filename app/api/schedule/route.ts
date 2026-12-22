export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { and, desc, eq, gte, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import { drafts, sentEmails, settings, sendLog } from '@/lib/schema'
import { aiDrafts } from '@/lib/byline'
import { draftFor } from '@/lib/drafts'
import { ensureSchema } from '@/lib/ensure-schema'
import { closeDead } from '@/lib/send-issue'
import { warnings } from '@/lib/missed'
import { evaluateSend, nextSendLabel, normalizeFrequency, getIssueDate, weeklyDay } from '@/lib/schedule'
import { adminOnly } from '@/lib/admin-only'

const SCHEDULE_KEYS = ['schedule_frequency', 'autosend_enabled', 'schedule_day', 'ai_drafts'] as const

export async function GET() {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    await ensureSchema()
    await closeDead()
    const today = getIssueDate()
    const [rows, log, sent, marked, draft] = await Promise.all([
      db.select().from(settings),
      db.select().from(sendLog).orderBy(desc(sendLog.createdAt)).limit(10).catch(() => []),
      db.select({ day: sentEmails.issueDate }).from(sentEmails).where(and(gte(sentEmails.issueDate, today), ne(sentEmails.status, 'failed'))),
      db.select({ day: drafts.issueDate, skippedAt: drafts.skippedAt }).from(drafts).where(and(gte(drafts.issueDate, today), eq(drafts.language, 'en'))),
      draftFor(today, 'en'),
    ])
    const out = sent.map(r => r.day!), stopped = marked.filter(r => r.skippedAt && !out.includes(r.day!)).map(r => r.day!)
    const map: Record<string, string> = {}
    for (const row of rows) if (row.value !== null) map[row.key] = row.value

    const current = {
      schedule_frequency: normalizeFrequency(map.schedule_frequency),
      autosend_enabled: map.autosend_enabled === 'true' ? 'true' : 'false',
      schedule_day: String(weeklyDay(map)),
      ai_drafts: aiDrafts(map) ? 'true' : 'false',
    }
    return NextResponse.json({
      ...current,
      nextSend: nextSendLabel(current, new Date(), { out, stopped, waiting: evaluateSend({ settings: current, issueDate: today, draft, alreadySent: out.includes(today) }).ok }),
      stoppedToday: stopped.includes(today),
      issueDate: today,
      log,
      warnings: await warnings(map),
    })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch schedule' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const body = await req.json()
    for (const key of SCHEDULE_KEYS) {
      if (body[key] === undefined) continue
      const value = key === 'schedule_frequency' ? normalizeFrequency(String(body[key]))
        : key === 'schedule_day' ? String(weeklyDay({ schedule_day: String(body[key]) }))
        : (body[key] === true || body[key] === 'true' ? 'true' : 'false')
      await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } })
    }
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to save schedule' }, { status: 500 })
  }
}
