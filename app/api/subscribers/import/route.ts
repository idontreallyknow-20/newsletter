import { NextResponse } from 'next/server'
import { inArray } from 'drizzle-orm'
import { plain } from '@/lib/address'
import { db } from '@/lib/db'
import { ensureSchema } from '@/lib/ensure-schema'
import { erasedAmong } from '@/lib/erase'
import { subscribers } from '@/lib/schema'
import { strictest } from '@/lib/import-rows'
import { MissingSecretError } from '@/lib/secret'
import { isValidEmail, normalizeEmail } from '@/lib/validate-email'
import { oneLine } from '@/lib/settings'
import { adminOnly } from '@/lib/admin-only'

/**
 * Body: { rows: [{ email, name?, language?, frequency?, status? }] }.
 * Anyone already here is left exactly as they are, so an import can never put
 * back someone who left. Someone who was erased is left out too. Rows are marked consent_source 'import'. People marked
 * unsubscribed, bounced or complained in the file come in that way. With
 * check: true nothing is saved, and the answer says what would happen.
 */
export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const body = await req.json().catch(() => null)
    const rows: unknown[] = Array.isArray(body?.rows) ? body.rows : []
    if (rows.length === 0) return NextResponse.json({ error: 'No rows provided' }, { status: 400 })
    if (rows.length > 10_000) return NextResponse.json({ error: 'Maximum 10,000 rows per import' }, { status: 400 })

    await ensureSchema()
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
    const list = Array.from(byEmail.values()), would: { mail: number; off: number; here: number; invalid: number; /** Left out because they were erased. */ erased?: number } = { mail: 0, off: 0, here: 0, invalid: rows.length - list.length }
    for (let i = 0; i < list.length; i += 1000) {
      const part = list.slice(i, i + 1000)
      const here = new Set((await db.select({ email: plain(subscribers.email).mapWith(String) }).from(subscribers).where(inArray(plain(subscribers.email), part.map(r => r.email)))).map(r => r.email))
      const unknown = part.filter(r => !here.has(r.email)), erased = await erasedAmong(unknown.map(r => r.email))
      const fresh = unknown.filter(r => !erased.has(r.email)), mail = fresh.filter(r => r.status === 'active').length
      would.mail += mail; would.off += fresh.length - mail; would.here += here.size
      if (erased.size) would.erased = (would.erased ?? 0) + erased.size
      if (fresh.length && body.check !== true) inserted += (await db.insert(subscribers).values(fresh).onConflictDoNothing().returning({ id: subscribers.id })).length
    }
    return NextResponse.json(body.check === true ? would : { inserted, skipped: rows.length - inserted, invalid: would.invalid })
  } catch (err) {
    return NextResponse.json({ error: err instanceof MissingSecretError ? err.message : 'Import failed' }, { status: 500 })
  }
}
