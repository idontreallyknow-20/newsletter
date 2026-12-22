// Someone who asks to be erased leaves no address behind. What stays in the
// record of who got what is a mark made from the address with a secret, so
// nobody can read it back, and the same text is still never mailed twice to
// someone who signs up again. The mark is kept on a list of its own as well, so
// that an old export can't bring back someone who never got an issue.
import { createHmac } from 'crypto'
import { eq, sql, type SQL } from 'drizzle-orm'
import { plain } from '@/lib/address'
import { db } from '@/lib/db'
import { hashKey } from '@/lib/rate-limit'
import { subscribers } from '@/lib/schema'
import { signingSecret } from '@/lib/secret'

const START = 'erased:'
export const isErased = (email: string) => email.startsWith(START)

/** The mark for an address, worked out by the database. */
export function erasedMark(email: SQL): SQL {
  const pepper = createHmac('sha256', signingSecret()).update('erased readers').digest('hex')
  return sql`${START}::text || encode(sha256(convert_to(${pepper}::text || ${email}, 'UTF8')), 'hex')`
}

/**
 * Every spelling of the address, in one statement, so there is never half an erasure. An old issue may have gone to two
 * of them, and only one row per issue can carry the plain mark: the one that says they have it. Rows nobody has mailed
 * yet are closed, not left waiting.
 */
export async function eraseReader(id: number): Promise<boolean> {
  const [reader] = await db.select({ email: plain(subscribers.email).mapWith(String) }).from(subscribers).where(eq(subscribers.id, id)).limit(1)
  if (!reader) return false
  const { rows } = await db.execute(sql`
    WITH gone AS (DELETE FROM subscribers WHERE ${plain(sql`email`)} = ${reader.email} RETURNING id),
    marked AS (
      UPDATE deliveries d SET email = ${erasedMark(sql`${reader.email}::text`)} || CASE WHEN n.nth > 1 THEN ':' || n.nth ELSE '' END, subscriber_id = NULL,
        status = CASE WHEN d.batch_key IS NULL AND d.status IN ('queued', 'failed') THEN 'skipped' ELSE d.status END,
        error = CASE WHEN d.error IS NULL THEN NULL ELSE 'Erased' END
      FROM (SELECT id, row_number() OVER (PARTITION BY sent_email_id ORDER BY (status IN ('sent', 'sending') OR batch_key IS NOT NULL) DESC, id) AS nth
        FROM deliveries WHERE ${plain(sql`email`)} = ${reader.email}) n
      WHERE d.id = n.id
    ),
    kept AS (INSERT INTO erased (mark) SELECT ${erasedMark(sql`${reader.email}::text`)} WHERE EXISTS (SELECT 1 FROM gone) ON CONFLICT DO NOTHING),
    asked AS (DELETE FROM rate_limits WHERE key = ${hashKey(`mail:${reader.email}`)})
    SELECT id FROM gone`)
  return rows.length > 0
}

/** Which of these plain addresses were erased. Those from before the list was kept are known by the record of what they got. */
export async function erasedAmong(emails: string[]): Promise<Set<string>> {
  if (!emails.length) return new Set()
  const { rows } = await db.execute(sql`SELECT v.email FROM (SELECT x.email, ${erasedMark(sql`x.email`)} AS mark FROM (VALUES ${sql.join(emails.map(e => sql`(${e}::text)`), sql`, `)}) AS x(email)) v
    WHERE EXISTS (SELECT 1 FROM erased e WHERE e.mark = v.mark) OR EXISTS (SELECT 1 FROM deliveries d WHERE ${plain(sql`d.email`)} = v.mark)`)
  return new Set((rows as { email: string }[]).map(r => r.email))
}
