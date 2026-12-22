// One person, however they typed their address. Until July 2026 it was stored
// as typed, so Ada@Example.com and ada@example.com can both be rows. Nothing
// rewrites those rows: every lookup compares the plain form instead, and two
// rows for one address count as one reader.
import { sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { subscribers } from '@/lib/schema'

/** Indexed in lib/ensure-schema.ts. Write it the same way there. */
export const plain = (email: SQL | AnyColumn) => sql`lower(btrim(${email}))`
/** Every row of the reader with this address, which normalizeEmail() has already made plain. */
export const isReader = (email: string) => sql`${plain(subscribers.email)} = ${email}`

/** Any one of these on record keeps the address off the list, whatever its other row says. */
const OFF = ['complained', 'bounced', 'unsubscribed', 'archived']
const off = sql.raw(OFF.map(s => `'${s}'`).join(', '))
/** Where an address stands when its rows disagree. A sign-up nobody confirmed takes nothing away from a reader who is on the list. */
export const standing = (statuses: string[]) => OFF.find(s => statuses.includes(s)) ?? (statuses.includes('active') ? 'active' : statuses[0])

/** The mail service refused this delivery for its address. A refusal of the sender or the text names another field, and says nothing about the reader. */
const refusal = "d.status = 'failed' AND d.batch_key IS NULL AND NOT d.retryable AND d.error LIKE '%`to`%'"
/** When this address was last tried, if it was refused then. Null once an issue got through, and for an address nobody tried. */
export const refusedAt = (email: SQL | AnyColumn) => sql`(SELECT CASE WHEN d.status = 'failed' THEN d.batch_at END FROM deliveries d WHERE ${plain(sql`d.email`)} = ${plain(email)} AND (d.status = 'sent' OR (${sql.raw(refusal)})) ORDER BY d.batch_at DESC NULLS LAST, d.id DESC LIMIT 1)`

/** This row gets mail: it is active, its address wasn't refused, no other spelling left, and of two active ones it is the newest, which has the choices made last. */
export function onTheList(row: 's' | 'subscribers'): SQL {
  const s = sql.raw(row)
  return sql`(${s}.status = 'active' AND NOT EXISTS (SELECT 1 FROM subscribers o WHERE ${plain(sql`o.email`)} = ${plain(sql`${s}.email`)} AND o.id <> ${s}.id
    AND (o.status IN (${off}) OR (o.status = 'active' AND o.id > ${s}.id))) AND ${refusedAt(sql`${s}.email`)} IS NULL)`
}

/** Someone with this address is on the list right now. */
export const stillOn = (email: SQL | AnyColumn) => sql`(SELECT COALESCE(bool_or(s.status = 'active') AND NOT bool_or(s.status IN (${off})), false) FROM subscribers s WHERE ${plain(sql`s.email`)} = ${plain(email)})`
