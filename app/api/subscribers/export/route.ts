import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { adminOnly } from '@/lib/admin-only'

/** Quoted, and with a leading ' where a spreadsheet would run the cell as a formula. */
function cell(value: string | Date | number | null): string {
  const s = (value instanceof Date ? value.toISOString() : String(value ?? '')).replace(/"/g, '""')
  return `"${/^[=+\-@\t\r]/.test(s) ? `'${s}` : s}"`
}

export async function GET() {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const rows = await db.select().from(subscribers).orderBy(subscribers.createdAt, subscribers.id)
    const csv = [
      'id,name,email,status,language,frequency,created_at,consent_at,consent_source,confirmed_at',
      ...rows.map(r => [r.id, r.name, r.email, r.status, r.language, r.frequency, r.createdAt, r.consentAt, r.consentSource, r.confirmedAt].map(cell).join(',')),
    ].join('\r\n')
    // The mark at the front makes Excel read Chinese names correctly.
    return new NextResponse(`\ufeff${csv}\r\n`, {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="subscribers.csv"', 'Cache-Control': 'no-store' },
    })
  } catch {
    return NextResponse.json({ error: 'Export failed' }, { status: 500 })
  }
}
