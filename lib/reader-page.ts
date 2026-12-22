import { cache } from 'react'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { readerFromLink } from '@/lib/links'

export type LinkParams = { email?: string | string[]; token?: string | string[]; lang?: string }
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

const find = cache(async (email: string) => {
  try {
    const [row] = await db.select({ frequency: subscribers.frequency, language: subscribers.language, status: subscribers.status }).from(subscribers).where(eq(subscribers.email, email)).limit(1)
    return { row, broken: false }
  } catch { return { row: undefined, broken: true } }
})

/** Who a signed link belongs to, looked up once for the page and its title. */
export async function linkedReader(q: LinkParams) {
  const reader = readerFromLink({ get: name => one(q[name as keyof LinkParams]) })
  return { reader, ...(reader ? await find(reader.email) : { row: undefined, broken: false }) }
}
