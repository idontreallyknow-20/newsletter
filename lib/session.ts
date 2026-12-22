// The dashboard session. The cookie is a number and a signature made with the
// dashboard password. The number is kept in the database, and signing out adds
// one to it, so every cookie handed out before stops working, on every device.
// Web Crypto only: the middleware runs this too.
import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/schema'

export const COOKIE = 'nhq_session'
const KEY = 'session_version'

async function version(): Promise<string> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)).limit(1)
  return row?.value ?? '1'
}

async function sign(n: string, password: string): Promise<string> {
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = await crypto.subtle.sign('HMAC', key, text.encode(`nhq_session_v2:${n}`))
  return `${n}.${Array.from(new Uint8Array(mac), b => b.toString(16).padStart(2, '0')).join('')}`
}

/** Takes the same time wherever the first difference is. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** A cookie for someone who just gave the right password. With the database down it is made for the first session, and at worst they sign in once more. */
export const newSession = async (password: string) => sign(await version().catch(() => '1'), password)

/** 'unsure': the signature is right, and the database can't say whether it was signed out since. */
export async function checkSession(cookie: string | undefined): Promise<'in' | 'out' | 'unsure'> {
  const password = process.env.DASHBOARD_PASSWORD, n = /^(\d{1,9})\./.exec(cookie ?? '')?.[1]
  if (!password || !n || !same(cookie!, await sign(n, password))) return 'out'
  try { return n === await version() ? 'in' : 'out' } catch { return 'unsure' }
}

/** Signs out every device. */
export const endSessions = () => db.insert(settings).values({ key: KEY, value: '2' })
  .onConflictDoUpdate({ target: settings.key, set: { value: sql`(COALESCE(${settings.value}, '1')::int + 1)::text` } })
