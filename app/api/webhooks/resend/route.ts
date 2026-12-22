import { NextResponse } from 'next/server'
import { and, eq, inArray, isNull, ne } from 'drizzle-orm'
import { plain } from '@/lib/address'
import { db } from '@/lib/db'
import { deliveries, subscribers, webhookEvents } from '@/lib/schema'
import { ensureSchema } from '@/lib/ensure-schema'
import { background } from '@/lib/background'
import { syncToResendAudience } from '@/lib/email'
import { errorMessage } from '@/lib/cron'
import { verifyWebhook } from '@/lib/webhook'

interface ResendEvent { type?: string; data?: { email_id?: string; to?: string[] | string; bounce?: { type?: string } } }

/**
 * Bounces and spam complaints. A mailbox that does not exist, or a person who
 * pressed "spam", is never mailed again. Mailing them anyway is what gets a
 * sender blocked for everyone else.
 */
export async function POST(req: Request) {
  const body = await req.text()
  if (!verifyWebhook(req.headers, body, process.env.RESEND_WEBHOOK_SECRET)) return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  try {
    const id = req.headers.get('svix-id')!
    const event = JSON.parse(body) as ResendEvent
    const type = String(event.type ?? '')
    await ensureSchema()
    const [seen] = await db.select({ id: webhookEvents.id }).from(webhookEvents).where(eq(webhookEvents.id, id)).limit(1)
    if (seen) return NextResponse.json({ ok: true, duplicate: true })

    const to = [event.data?.to ?? []].flat().filter((e): e is string => typeof e === 'string').map(e => e.trim().toLowerCase())
    // "Transient" is a full mailbox or a server having a bad day. Those get the next issue as usual.
    const hardBounce = type === 'email.suppressed' || (type === 'email.bounced' && event.data?.bounce?.type === 'Permanent')
    const complaint = type === 'email.complained'
    if (to.length && (hardBounce || complaint)) {
      const status = complaint ? 'complained' : 'bounced'
      await db.update(subscribers).set({ status }).where(and(inArray(plain(subscribers.email), to), complaint ? ne(subscribers.status, 'complained') : inArray(subscribers.status, ['active', 'pending', 'archived'])))
      background('webhook', () => Promise.all(to.map(email => syncToResendAudience({ email, unsubscribed: true }))))
    }
    const word = complaint ? 'complained' : type === 'email.bounced' || type === 'email.suppressed' ? 'bounced' : type === 'email.delivered' ? 'delivered' : type === 'email.failed' ? 'failed' : null
    if (word && event.data?.email_id) {
      // Events can arrive out of order. "Delivered" never covers up a complaint.
      await db.update(deliveries).set({ event: word, updatedAt: new Date() })
        .where(and(eq(deliveries.providerId, event.data.email_id), word === 'delivered' ? isNull(deliveries.event) : undefined))
    }
    // Last, so an event that failed above is handled when Resend tries again. Handling one twice changes nothing.
    await db.insert(webhookEvents).values({ id, type }).onConflictDoNothing()
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[webhook]', errorMessage(err))
    return NextResponse.json({ error: 'Not handled' }, { status: 500 }) // Resend retries
  }
}
