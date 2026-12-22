import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { drafts } from '@/lib/schema'
import { eq } from 'drizzle-orm'
import { rowId } from '@/lib/run'
import { adminOnly } from '@/lib/admin-only'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const id = rowId((await params).id)
    if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    const [row] = await db.select().from(drafts).where(eq(drafts.id, id))
    if (!row) return NextResponse.json({ error: 'Draft not found' }, { status: 404 })
    return NextResponse.json(row)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch draft' }, { status: 500 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const id = rowId((await params).id)
    if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    await db.delete(drafts).where(eq(drafts.id, id))
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete draft' }, { status: 500 })
  }
}
