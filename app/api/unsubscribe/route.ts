import { NextResponse } from 'next/server'
import { ensureSchema } from '@/lib/ensure-schema'
import { readerFromLink, undoToken } from '@/lib/links'
import { readFields, seeOther } from '@/lib/form'
import { leave } from '@/lib/readers'
import { errorMessage } from '@/lib/cron'

/** Opening the link only shows the page. Mail scanners open every link they see. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  return seeOther(req, '/unsubscribe', { email: q.get('email') ?? undefined, token: q.get('token') ?? undefined, lang: q.get('lang') ?? undefined })
}

/**
 * Two callers. A mail app's one-click button (RFC 8058) posts to the
 * List-Unsubscribe address and gets JSON. The button on /unsubscribe sends
 * page=1 and gets a page. Both take effect at once.
 */
export async function POST(req: Request) {
  const fields = await readFields(req)
  const page = fields.get('page') === '1'
  try {
    const reader = readerFromLink(fields)
    if (!reader) {
      // No rate limit: a wrong signature never reaches the database, and Gmail
      // posts for many readers from the same few addresses.
      if (page) return seeOther(req, '/unsubscribe', { error: 'link', lang: fields.get('lang') ?? undefined })
      return NextResponse.json({ error: 'Invalid token' }, { status: 403 })
    }
    await ensureSchema()
    const was = await leave(reader.email)
    if (!page) return NextResponse.json({ success: true })
    let undo: string | undefined
    try { if (was) undo = undoToken(was) } catch { /* no signing key: they are off the list, there is just no undo */ }
    return seeOther(req, '/unsubscribed', { t: undo, lang: was?.language === 'zh' ? 'zh' : undefined })
  } catch (err) {
    console.error('[unsubscribe]', errorMessage(err))
    if (page) return seeOther(req, '/unsubscribe', { email: fields.get('email') ?? undefined, token: fields.get('token') ?? undefined, error: 'server' })
    return NextResponse.json({ error: 'Unsubscribe failed' }, { status: 500 })
  }
}
