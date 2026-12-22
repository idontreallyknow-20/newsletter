import { ensureSchema } from '@/lib/ensure-schema'
import { verifyReaderGrant } from '@/lib/secret'
import { readFields, seeOther } from '@/lib/form'
import { acceptGrant } from '@/lib/readers'
import { errorMessage } from '@/lib/cron'

/** Opening it changes nothing. */
export async function GET(req: Request) {
  return seeOther(req, '/confirm', { t: new URL(req.url).searchParams.get('t') ?? undefined })
}

/** The button on /confirm and "Put me back" on /unsubscribed. Field: t, a signed grant. */
export async function POST(req: Request) {
  const fields = await readFields(req)
  const t = fields.get('t') ?? '', lang = fields.get('lang') === 'zh' ? 'zh' : undefined
  try {
    const grant = verifyReaderGrant(t)
    if (!grant) return seeOther(req, '/confirm', { error: 'link', lang })
    await ensureSchema()
    const done = await acceptGrant(grant)
    return seeOther(req, '/confirm', { ...(done ? { done: grant.purpose === 'confirm' ? '1' : 'back' } : { error: 'link' }), lang: grant.language === 'zh' ? 'zh' : undefined })
  } catch (err) {
    console.error('[confirm]', errorMessage(err))
    return seeOther(req, '/confirm', { t, error: 'server', lang })
  }
}
