import { NextResponse } from 'next/server'
import { clientIp, rateLimit } from '@/lib/rate-limit'
import { isValidEmail, normalizeEmail } from '@/lib/validate-email'
import { ensureSchema } from '@/lib/ensure-schema'
import { errorMessage, loadSettings } from '@/lib/cron'
import { signUp } from '@/lib/readers'
import { oneLine } from '@/lib/settings'
import { seeOther } from '@/lib/form'

const MAX_BODY = 10_000

/**
 * Sign up. Used by this site and by Joseph's personal site, so the request is
 * fixed: JSON { email, language?, frequency?, name?, website? }.
 *
 * A valid address always gets the same answer, { success: true }, whether it
 * is new, already on the list, unsubscribed or blocked. Anything else would
 * let a stranger look up who reads this. { confirm: true } is added for
 * everyone alike when double opt-in is on.
 *
 * A plain form (no script on the page yet) sends the same fields and is
 * answered with a page instead.
 */
export async function POST(req: Request) {
  const form = (req.headers.get('content-type') ?? '').includes('urlencoded')
  let page = '/subscribe'
  try {
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return NextResponse.json({ error: 'Request too large' }, { status: 413 })
    const raw = await req.text()
    if (raw.length > MAX_BODY) return NextResponse.json({ error: 'Request too large' }, { status: 413 })
    let body: Record<string, unknown>
    try { body = form ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw) } catch { body = {} }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) body = {}
    // Read before anything can refuse, so a refusal is in the reader's language too.
    if (form && body.page === 'zh') { page = '/zh/subscribe'; body.language ??= 'zh' }

    await ensureSchema()
    const ip = clientIp(req)
    // Room for a classroom or an office behind one address, not for a script.
    const [minute, hour] = await Promise.all([rateLimit(`subscribe:m:${ip}`, 10, 60_000), rateLimit(`subscribe:h:${ip}`, 60, 3_600_000)])
    if (!minute || !hour) return form ? seeOther(req, page, { state: 'fail' }) : NextResponse.json({ error: 'Too many requests' }, { status: 429, headers: { 'Retry-After': '60' } })

    const doubleOptIn = (await loadSettings()).double_opt_in === 'true'
    const answer = () => form ? seeOther(req, page, { state: doubleOptIn ? 'confirm' : 'done' }) : NextResponse.json({ success: true, ...(doubleOptIn ? { confirm: true } : {}) })
    // Hidden field. People never see it, bots fill it in.
    if (body.website) return answer()

    const email = normalizeEmail(body.email)
    if (!isValidEmail(email)) return form ? seeOther(req, page, { state: 'bad' }) : NextResponse.json({ error: 'Valid email is required' }, { status: 400 })
    await signUp({
      email,
      name: oneLine(body.name, 100) || undefined,
      language: body.language === 'zh' ? 'zh' : 'en',
      frequency: body.frequency === 'daily' ? 'daily' : body.frequency === 'both' ? 'both' : 'weekly',
    }, doubleOptIn)
    return answer()
  } catch (err) {
    console.error('[subscribe]', errorMessage(err))
    if (form) return seeOther(req, page, { state: 'fail' })
    return NextResponse.json({ error: 'Subscription failed' }, { status: 500 })
  }
}
