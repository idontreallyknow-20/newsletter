import { ensureSchema } from '@/lib/ensure-schema'
import { verifyReaderGrant } from '@/lib/secret'
import { readFields, readIn, seeOther } from '@/lib/form'
import { acceptGrant } from '@/lib/readers'
import { errorMessage } from '@/lib/cron'

/** Opening it changes nothing. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  return seeOther(req, '/confirm', { t: q.get('t') ?? undefined, lang: q.get('lang') ?? undefined })
}

/** The button on /confirm and "Put me back" on /unsubscribed. Field: t, a signed grant. */
export async function POST(req: Request) {
  const fields = await readFields(req)
  const t = fields.get('t') ?? '', page = readIn(fields), was = verifyReaderGrant(t, 0)
  const lang = (was?.language ?? fields.get('lang')) === 'zh' ? 'zh' : undefined, late = { error: 'link', undo: was?.purpose === 'undo' ? '1' : undefined, lang, page }
  try {
    const grant = verifyReaderGrant(t)
    if (!grant) return seeOther(req, '/confirm', late)
    await ensureSchema()
    const done = await acceptGrant(grant)
    // The page believes `done` only beside the signed link that did it.
    return seeOther(req, '/confirm', done ? { done: grant.purpose === 'confirm' ? '1' : 'back', t, lang, page } : late)
  } catch (err) {
    console.error('[confirm]', errorMessage(err))
    return seeOther(req, '/confirm', { t, error: 'server', lang, page })
  }
}
