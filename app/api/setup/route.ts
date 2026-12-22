import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { sql } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { checkSession, COOKIE } from '@/lib/session'
import { SCHEMA_STATEMENTS, DEFAULT_SETTINGS } from '@/lib/ensure-schema'

export async function GET() {
  if (!process.env.DASHBOARD_PASSWORD) return NextResponse.json({ error: 'Server not configured' }, { status: 500 })
  // On a new database there is no table to look the session up in yet, and this is what makes it.
  if (await checkSession((await cookies()).get(COOKIE)?.value) === 'out') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Pre-load default settings (never overwrites values you've already set)
  const statements = [
    ...SCHEMA_STATEMENTS,
    ...DEFAULT_SETTINGS.map(([key, value]) => sql`INSERT INTO settings (key, value) VALUES (${key}, ${value}) ON CONFLICT (key) DO NOTHING`),
  ]

  const results: string[] = []
  for (const statement of statements) {
    try {
      await db.execute(statement)
      results.push('ok')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      results.push(`error: ${msg}`)
    }
  }
  const hasError = results.some(r => r.startsWith('error'))
  return NextResponse.json({ ok: !hasError, results })
}
