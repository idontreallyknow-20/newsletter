import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { eq } from 'drizzle-orm'
import { rowId } from '@/lib/run'
import { ensureSchema } from '@/lib/ensure-schema'
import { eraseReader } from '@/lib/erase'
import { leave } from '@/lib/readers'
import { adminOnly } from '@/lib/admin-only'

/** Take someone off the list because they asked. Body: { status: 'unsubscribed' }. The record stays, which is what keeps them off. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const id = rowId((await params).id), body = await req.json().catch(() => null)
    if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    // Only off. Putting someone back on takes their own button.
    if (body?.status !== 'unsubscribed') return NextResponse.json({ error: 'Only status "unsubscribed" can be set' }, { status: 400 })
    const [reader] = await db.select({ email: subscribers.email }).from(subscribers).where(eq(subscribers.id, id)).limit(1)
    if (!reader) return NextResponse.json({ error: 'That reader isn’t here any more' }, { status: 404 })
    await leave(reader.email)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to unsubscribe' }, { status: 500 })
  }
}

/** Delete someone's details because they asked. Their address goes from the record of who got what, too. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await adminOnly()
  if (denied) return denied
  try {
    const id = rowId((await params).id)
    if (!id) return NextResponse.json({ error: 'Invalid id' }, { status: 400 })
    await ensureSchema()
    await eraseReader(id)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete subscriber' }, { status: 500 })
  }
}
