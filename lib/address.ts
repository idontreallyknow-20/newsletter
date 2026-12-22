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

/** Is this error about the address? One about the sender or the text names another field, and says nothing about the reader. */
export const blamesAddress = (error: string) => error.includes('`to`')
/** Every refusal of an address that still counts: no issue got through later, and nobody has pressed a button in a mail to it since. */
const refusals = sql`FROM deliveries d WHERE d.status = 'failed' AND d.batch_key IS NULL AND NOT d.retryable AND d.error LIKE '%\`to\`%'
  AND NOT EXISTS (SELECT 1 FROM deliveries l WHERE ${plain(sql`l.email`)} = ${plain(sql`d.email`)} AND l.status = 'sent' AND (l.batch_at, l.id) > (d.batch_at, d.id))
  AND NOT EXISTS (SELECT 1 FROM subscribers c WHERE ${plain(sql`c.email`)} = ${plain(sql`d.email`)} AND c.confirmed_at > d.batch_at)`
/** When this address was last tried, if it was refused then. Null once it is known to work, and for an address nobody tried. */
export const refusedAt = (email: SQL | AnyColumn) => sql`(SELECT max(d.batch_at) ${refusals} AND ${plain(sql`d.email`)} = ${plain(email)})`

/** This row gets mail: it is active, its address wasn't refused, no other spelling left, and of two active ones it is the newest, which has the choices made last. The refused ones are collected once, as an array: asked for each reader, or as NOT IN right after a big import, a long list takes seconds. */
export function onTheList(row: 's' | 'subscribers'): SQL {
  const s = sql.raw(row)
  return sql`(${s}.status = 'active' AND NOT EXISTS (SELECT 1 FROM subscribers o WHERE ${plain(sql`o.email`)} = ${plain(sql`${s}.email`)} AND o.id <> ${s}.id
    AND (o.status IN (${off}) OR (o.status = 'active' AND o.id > ${s}.id))) AND ${plain(sql`${s}.email`)} <> ALL (ARRAY(SELECT ${plain(sql`d.email`)} ${refusals})))`
}

/** Someone with this address is on the list right now. */
export const stillOn = (email: SQL | AnyColumn) => sql`(SELECT COALESCE(bool_or(s.status = 'active') AND NOT bool_or(s.status IN (${off})), false) FROM subscribers s WHERE ${plain(sql`s.email`)} = ${plain(email)})`
