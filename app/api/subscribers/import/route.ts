import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { strictest } from '@/lib/import-rows'
import { isValidEmail, normalizeEmail } from '@/lib/validate-email'
import { oneLine } from '@/lib/settings'

/**
 * Body: { rows: [{ email, name?, language?, frequency?, status? }] }.
 * Anyone already here is left exactly as they are, so an import can never put
 * back someone who left. Rows are marked consent_source 'import'. People marked
 * unsubscribed, bounced or complained in the file come in that way.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null)
    const rows: unknown[] = Array.isArray(body?.rows) ? body.rows : []
    if (rows.length === 0) return NextResponse.json({ error: 'No rows provided' }, { status: 400 })
    if (rows.length > 10_000) return NextResponse.json({ error: 'Maximum 10,000 rows per import' }, { status: 400 })

    const now = new Date()
    const byEmail = new Map<string, typeof subscribers.$inferInsert>()
    for (const raw of rows) {
      const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
      const email = normalizeEmail(r.email)
      if (!isValidEmail(email)) continue
      const status = strictest([String(r.status)]), first = byEmail.get(email)
      // The same address again: the first row keeps its name and choices, and the stricter status counts.
      if (first) { first.status = strictest([first.status!, status]); continue }
      byEmail.set(email, {
        email, status, name: oneLine(r.name, 100) || null,
        language: r.language === 'zh' ? 'zh' : 'en', frequency: r.frequency === 'daily' || r.frequency === 'both' ? r.frequency : 'weekly',
        consentAt: now, consentSource: 'import',
      })
    }
    let inserted = 0
    const list = Array.from(byEmail.values())
    for (let i = 0; i < list.length; i += 1000) {
      inserted += (await db.insert(subscribers).values(list.slice(i, i + 1000)).onConflictDoNothing().returning({ id: subscribers.id })).length
    }
    return NextResponse.json({ inserted, skipped: rows.length - inserted, invalid: rows.length - list.length })
  } catch {
    return NextResponse.json({ error: 'Import failed' }, { status: 500 })
  }
}
