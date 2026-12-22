// Fixed-window counter in Postgres, so every server instance shares one count.
// If the database cannot be reached it falls back to this instance's memory:
// a limiter that is down must not take signup or login down with it.
import { createHmac } from 'crypto'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { errorMessage } from '@/lib/errors'

const memory = new Map<string, { count: number; resetAt: number }>()

/** Addresses and IPs never reach the table, only a keyed hash of them. */
export function hashKey(key: string): string {
  const secret = process.env.EMAIL_TOKEN_SECRET || process.env.DASHBOARD_PASSWORD || 'rate-limit'
  return createHmac('sha256', secret).update(`rl:${key}`).digest('hex').slice(0, 40)
}

export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'unknown'
}

/** Counts one use of `key`. False once it has been used more than `limit` times in the window. */
export async function rateLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const id = hashKey(key), now = Date.now()
  try {
    const nowIso = new Date(now).toISOString(), reset = new Date(now + windowMs).toISOString()
    const { rows } = await db.execute(sql`
      INSERT INTO rate_limits (key, count, reset_at) VALUES (${id}, 1, ${reset}::timestamptz)
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limits.reset_at <= ${nowIso}::timestamptz THEN 1 ELSE rate_limits.count + 1 END,
        reset_at = CASE WHEN rate_limits.reset_at <= ${nowIso}::timestamptz THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
      RETURNING count`)
    // Sweep now and then instead of running another cron.
    if (Math.random() < 0.02) await db.execute(sql`DELETE FROM rate_limits WHERE reset_at < ${nowIso}::timestamptz`)
    return Number((rows[0] as { count: number }).count) <= limit
  } catch (err) {
    console.error('[rate-limit] database unavailable, counting in memory:', errorMessage(err))
    if (memory.size > 5000) memory.clear()
    const entry = memory.get(id)
    if (!entry || entry.resetAt <= now) { memory.set(id, { count: 1, resetAt: now + windowMs }); return true }
    return ++entry.count <= limit
  }
}

export async function clearRateLimit(key: string) {
  const id = hashKey(key)
  memory.delete(id)
  try { await db.execute(sql`DELETE FROM rate_limits WHERE key = ${id}`) } catch { /* it expires on its own */ }
}
