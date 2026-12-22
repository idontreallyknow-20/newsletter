import { NextResponse } from 'next/server'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/schema'
import { EDITABLE_SETTINGS } from '@/lib/settings'
import { adminOnly } from '@/lib/admin-only'

export async function GET() {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const rows = await db.select().from(settings)
    const map: Record<string, string> = {}
    for (const row of rows) {
      // Bookkeeping rows (migration:*, schema_version) are not settings.
      if (row.value !== null && row.key in EDITABLE_SETTINGS) map[row.key] = row.value
    }
    return NextResponse.json(map)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
  }
}

/** Saves the keys in lib/settings.ts and ignores any other. One bad value saves nothing, and is named. */
export async function POST(req: Request) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const body = await req.json().catch(() => null)
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return NextResponse.json({ error: 'Body must be a JSON object' }, { status: 400 })
    const values: { key: string; value: string }[] = []
    for (const [key, check] of Object.entries(EDITABLE_SETTINGS)) {
      if (!Object.hasOwn(body, key)) continue
      const value = check(body[key])
      if (value === null) return NextResponse.json({ error: `That value for ${key.replace(/_/g, ' ')} does not work`, key }, { status: 400 })
      values.push({ key, value })
    }
    if (values.length) {
      await db.insert(settings).values(values).onConflictDoUpdate({ target: settings.key, set: { value: sql`excluded.value` } })
    }
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 })
  }
}
