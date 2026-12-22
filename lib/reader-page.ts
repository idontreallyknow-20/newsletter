import { cache } from 'react'
import { desc } from 'drizzle-orm'
import { isReader, standing } from '@/lib/address'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { readerFromLink } from '@/lib/links'

/** `page` is the language the page is read in. On /preferences `lang` is a choice in the form, and elsewhere it only says what the reader gets. */
export type LinkParams = { email?: string | string[]; token?: string | string[]; lang?: string; page?: string }
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

/** The reader's own row, for a page whose signed link has already said who they are. */
export const find = cache(async (email: string) => {
  try {
    const rows = await db.select({ frequency: subscribers.frequency, language: subscribers.language, status: subscribers.status }).from(subscribers).where(isReader(email)).orderBy(desc(subscribers.id))
    return { row: rows.length ? { ...rows[0], status: standing(rows.map(r => r.status)) } : undefined, broken: false }
  } catch { return { row: undefined, broken: true } }
})

/** Who a signed link belongs to, looked up once for the page and its title. */
export async function linkedReader(q: LinkParams) {
  const reader = readerFromLink({ get: name => one(q[name as keyof LinkParams]) })
  return { reader, ...(reader ? await find(reader.email) : { row: undefined, broken: false }) }
}

/** Chinese when the reader switched to it, and otherwise what their link or their record says. */
export const inChinese = (q: { page?: string }, otherwise: boolean) => (q.page === 'zh' || q.page === 'en' ? q.page === 'zh' : otherwise)

/** This page in the other language, still holding the signed link that opened it. A link that fails its signature is passed without the address, which no page repeats. */
export function twin(path: string, q: Record<string, string | string[] | undefined>, zh: boolean): string {
  const to = new URLSearchParams()
  for (const k of Object.keys(q)) { const v = one(q[k]); if (v !== null && k !== 'page') to.set(k, v) }
  to.set('page', zh ? 'en' : 'zh')
  return `${path}?${to}`
}
