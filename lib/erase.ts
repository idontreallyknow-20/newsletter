// Someone who asks to be erased leaves no address behind. What stays in the
// record of who got what is a mark made from the address with a secret, so
// nobody can read it back, and the same text is still never mailed twice to
// someone who signs up again.
import { createHmac } from 'crypto'
import { sql, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { signingSecret } from '@/lib/secret'

const START = 'erased:'
export const isErased = (email: string) => email.startsWith(START)

/** The mark for an address, worked out by the database. */
export function erasedMark(email: SQL): SQL {
  const pepper = createHmac('sha256', signingSecret()).update('erased readers').digest('hex')
  return sql`${START}::text || encode(sha256(convert_to(${pepper}::text || ${email}, 'UTF8')), 'hex')`
}

/** One statement, so there is never half an erasure. Rows nobody has mailed yet are closed, not left waiting. */
export async function eraseReader(id: number): Promise<boolean> {
  const { rows } = await db.execute(sql`
    WITH gone AS (DELETE FROM subscribers WHERE id = ${id} RETURNING id, email),
    marked AS (
      UPDATE deliveries d SET email = ${erasedMark(sql`gone.email`)}, subscriber_id = NULL,
        status = CASE WHEN d.batch_key IS NULL AND d.status IN ('queued', 'failed') THEN 'skipped' ELSE d.status END,
        error = CASE WHEN d.error IS NULL THEN NULL ELSE 'Erased' END
      FROM gone WHERE d.email = gone.email
    ),
    asked AS (DELETE FROM rate_limits USING gone WHERE rate_limits.key = 'mail:' || gone.email)
    SELECT id FROM gone`)
  return rows.length > 0
}
