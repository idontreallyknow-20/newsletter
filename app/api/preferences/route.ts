import { and, inArray } from 'drizzle-orm'
import { isReader } from '@/lib/address'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { readerFromLink } from '@/lib/links'
import { readFields, readIn, seeOther } from '@/lib/form'
import { errorMessage } from '@/lib/cron'

/** Old one-tap links. They open the page with that choice already picked. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  return seeOther(req, '/preferences', Object.fromEntries(['email', 'token', 'freq', 'lang'].map(k => [k, q.get(k) ?? undefined])))
}

/** The form on /preferences: email, token, freq (daily or weekly), lang (en or zh), read (the language of the page). */
export async function POST(req: Request) {
  const fields = await readFields(req)
  const link = { email: fields.get('email') ?? undefined, token: fields.get('token') ?? undefined, page: readIn(fields) }
  try {
    const reader = readerFromLink(fields)
    if (!reader) return seeOther(req, '/preferences', { error: 'link', lang: fields.get('lang') ?? undefined, page: link.page })
    const freq = fields.get('freq'), lang = fields.get('lang')
    const updates: { frequency?: string; language?: string } = {}
    if (freq === 'daily' || freq === 'weekly' || freq === 'both') updates.frequency = freq
    if (lang === 'en' || lang === 'zh') updates.language = lang
    if (Object.keys(updates).length === 0) return seeOther(req, '/preferences', { ...link, error: 'choice' })
    // Changing settings never puts someone back on the list. That takes a button that says so.
    await db.update(subscribers).set(updates).where(and(isReader(reader.email), inArray(subscribers.status, ['active', 'pending'])))
    return seeOther(req, '/preferences', { ...link, updated: '1' })
  } catch (err) {
    console.error('[preferences]', errorMessage(err))
    return seeOther(req, '/preferences', { ...link, error: 'server' })
  }
}
