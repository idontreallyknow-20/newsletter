import { NextResponse } from 'next/server'
import { and, count, desc, eq, ilike, or } from 'drizzle-orm'
import { isReader, standing } from '@/lib/address'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { isValidEmail, normalizeEmail } from '@/lib/validate-email'
import { oneLine } from '@/lib/settings'

const whole = (value: string | null, fallback: number, max: number) => /^\d{1,9}$/.test(value ?? '') ? Math.min(Number(value), max) : fallback

/** ?q= looks in names and addresses, ?status= narrows the list. byStatus always counts everyone. */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = Math.max(1, whole(searchParams.get('limit'), 100, 500))
    const offset = whole(searchParams.get('offset'), 0, 1e9)
    const q = oneLine(searchParams.get('q'), 100).replace(/[\\%_]/g, '\\$&'), status = searchParams.get('status')
    const which = and(
      q ? or(ilike(subscribers.email, `%${q}%`), ilike(subscribers.name, `%${q}%`)) : undefined,
      status ? eq(subscribers.status, status) : undefined,
    )

    const [rows, [{ total }], statuses] = await Promise.all([
      db.select().from(subscribers).where(which).orderBy(desc(subscribers.createdAt), desc(subscribers.id)).limit(limit).offset(offset),
      db.select({ total: count() }).from(subscribers).where(which),
      db.select({ status: subscribers.status, n: count() }).from(subscribers).groupBy(subscribers.status),
    ])
    return NextResponse.json({ subscribers: rows, total, limit, offset, byStatus: Object.fromEntries(statuses.map(r => [r.status, r.n])) })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch subscribers' }, { status: 500 })
  }
}

/** Why an address can't be added, in the words the list uses for it. */
const HERE: Record<string, string> = {
  active: 'They already get it', pending: 'They signed up and haven’t pressed the link in their confirmation email yet',
  unsubscribed: 'They left the list. Only they can come back, by signing up on the site', archived: 'They’re archived. They can come back by signing up on the site',
  bounced: 'Their address bounced, so it’s off the list', complained: 'They marked an issue as spam, so they can’t be added',
}

/** Add a reader by hand. Body: { email, name?, language?, frequency? }. */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null)
    const email = normalizeEmail(body?.email)
    if (!isValidEmail(email)) return NextResponse.json({ error: 'Valid email is required' }, { status: 400 })
    const here = () => db.select({ status: subscribers.status }).from(subscribers).where(isReader(email))
    let existing = await here()
    const [row] = existing.length ? [] : await db.insert(subscribers).values({
      email, name: oneLine(body.name, 100) || undefined, status: 'active',
      language: body.language === 'zh' ? 'zh' : 'en', frequency: body.frequency === 'daily' ? 'daily' : 'weekly',
      consentAt: new Date(), consentSource: 'dashboard',
    }).onConflictDoNothing().returning()
    if (row) return NextResponse.json(row, { status: 201 })
    if (!existing.length) existing = await here()
    return NextResponse.json({ error: HERE[standing(existing.map(r => r.status))] ?? 'That address is already here' }, { status: 409 })
  } catch {
    return NextResponse.json({ error: 'Failed to add subscriber' }, { status: 500 })
  }
}
