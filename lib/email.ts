// The only file that talks to Resend.
//
// The Resend library does not throw when a request is refused. It returns
// { error }. Everything here turns that into something a caller cannot miss:
// sendEmail throws, and sendBatch says exactly what is known about the batch.
import { Resend } from 'resend'
import { clock } from '@/lib/clock'
import { errorMessage, withoutAddresses } from '@/lib/errors'
import { oneLine } from '@/lib/settings'
export { buildEmailHtml } from './email-template'

let _resend: Resend | undefined
function getResend() {
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set')
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY)
  return _resend
}

const REQUEST_TIMEOUT_MS = 15_000

export interface OutgoingEmail {
  to: string
  subject: string
  html: string
  text: string
  /** The one-click URL for the List-Unsubscribe header. Leave out for mail to the owner. */
  unsubscribeUrl?: string
}
export interface Sender { fromName: string; fromEmail: string; replyTo?: string }

/** "Joseph, Daily Brief" <brief@...>: quoted when the name needs it, and never more than one line. */
export function formatFrom({ fromName, fromEmail }: Sender): string {
  const name = oneLine(fromName, 80).replace(/["\\<>]/g, '')
  if (!name) return fromEmail
  return /^[\p{L}\p{N} ._'-]+$/u.test(name) && !name.includes('.') ? `${name} <${fromEmail}>` : `"${name}" <${fromEmail}>`
}

function payload(mail: OutgoingEmail, sender: Sender) {
  return {
    from: formatFrom(sender),
    to: [mail.to],
    subject: oneLine(mail.subject, 250),
    html: mail.html,
    text: mail.text,
    ...(sender.replyTo ? { replyTo: sender.replyTo } : {}),
    // RFC 8058. Gmail and Yahoo show their own Unsubscribe button from these.
    ...(mail.unsubscribeUrl ? { headers: { 'List-Unsubscribe': `<${mail.unsubscribeUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
  }
}

/**
 * What a failed request means for the people in it:
 *  busy      not accepted, try again shortly
 *  unknown   no answer or a server error, so it may have been accepted. Only ever retried with the same key.
 *  accepted  the provider already has this key, so the earlier try did arrive
 *  rejected  refused, and it would be refused again
 *  stop      refused for a reason that applies to every email (key, domain, quota)
 * `halt` says the same as stop about the rest of the list when this batch itself is unknown.
 */
export type FailureKind = 'busy' | 'unknown' | 'accepted' | 'rejected' | 'stop'
export interface Failure { ok: false; kind: FailureKind; message: string; retryAfterMs?: number; halt?: boolean }
export type BatchResult = { ok: true; ids: (string | null)[]; refused: Map<number, string>; /** An earlier try of this request got no answer. */ unsure?: boolean } | Failure

type ResendError = { name?: string; message?: string; statusCode?: number | null }

export function classify(error: ResendError, headers?: Record<string, string> | null): Failure {
  const status = error.statusCode ?? 0
  const message = withoutAddresses(`${error.name ?? 'error'}: ${error.message ?? 'no message'}${status ? ` (${status})` : ''}`)
  const fail = (kind: FailureKind): Failure => {
    const after = Number(headers?.['retry-after'])
    return { ok: false, kind, message, ...(after > 0 ? { retryAfterMs: after * 1000 } : {}) }
  }
  if (error.name === 'invalid_idempotent_request') return fail('accepted')
  if (error.name === 'concurrent_idempotent_requests') return fail('unknown')
  if (error.name === 'daily_quota_exceeded' || error.name === 'monthly_quota_exceeded') return fail('stop')
  if (status === 429) return fail('busy')
  if (status === 401 || status === 403) return fail('stop')
  if (status === 0 || status >= 500 || status === 408) return fail('unknown')
  return fail('rejected')
}

async function withTimeout<T>(p: Promise<T>): Promise<T | 'timeout'> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([p, new Promise<'timeout'>(r => { timer = setTimeout(() => r('timeout'), REQUEST_TIMEOUT_MS) })])
  } finally { clearTimeout(timer) }
}

const TIMED_OUT: Failure = { ok: false, kind: 'unknown', message: `no answer from Resend within ${REQUEST_TIMEOUT_MS / 1000} seconds` }
const thrown = (err: unknown, kind: FailureKind): Failure => ({ ok: false, kind, message: errorMessage(err) })

/** One request, up to 100 readers. One bad address does not sink the other 99. */
async function tryBatch(mails: OutgoingEmail[], sender: Sender, key: string): Promise<BatchResult> {
  let client: Resend
  try { client = getResend() } catch (err) { return thrown(err, 'stop') }
  try {
    const res = await withTimeout(client.batch.send(mails.map(m => payload(m, sender)), { idempotencyKey: key, batchValidation: 'permissive' }))
    if (res === 'timeout') return TIMED_OUT
    if (res.error) return classify(res.error, res.headers)
    const refused = new Map((res.data as { errors?: { index: number; message: string }[] }).errors?.map(e => [e.index, withoutAddresses(e.message)]) ?? [])
    const accepted = res.data.data ?? []
    // Only the accepted ones come back, in order. If the counts disagree, do not guess which id is whose.
    const lined = accepted.length === mails.length - refused.size
    let next = 0
    return { ok: true, refused, ids: mails.map((_, i) => refused.has(i) || !lined ? null : accepted[next++]?.id ?? null) }
  } catch (err) { return thrown(err, 'unknown') }
}

/** tryBatch, with patience for the failures that pass. `deadline` is a Date.now() value. */
export async function sendBatch(mails: OutgoingEmail[], sender: Sender, key: string, deadline: number): Promise<BatchResult> {
  let sawUnknown = false
  for (let attempt = 0; ; attempt++) {
    const res = await tryBatch(mails, sender, key)
    if (res.ok) return { ...res, unsure: sawUnknown }
    if (res.kind === 'unknown') sawUnknown = true
    const wait = res.retryAfterMs ?? 1000 * 2 ** attempt
    const again = (res.kind === 'busy' || res.kind === 'unknown') && attempt < 3 && Date.now() + wait + 2_000 < deadline
    // If any try in this run may have arrived, the batch as a whole may have arrived. A refusal
    // later on says nothing about it: Resend can say 429 before it looks at the key.
    if (!again) return sawUnknown && res.kind !== 'accepted' ? { ...res, kind: 'unknown', halt: res.kind === 'stop' } : res
    await clock.sleep(wait)
  }
}

/** `kind` unknown means it may have arrived all the same. */
export class EmailError extends Error { constructor(message: string, readonly kind: FailureKind) { super(message) } }

/** One email. Throws if Resend did not take it. */
export async function sendEmail(mail: OutgoingEmail, sender: Sender, key?: string): Promise<string | null> {
  const client = getResend()
  for (let attempt = 0; ; attempt++) {
    let failure: Failure
    try {
      const res = await withTimeout(client.emails.send(payload(mail, sender), key ? { idempotencyKey: key } : undefined))
      if (res === 'timeout') failure = TIMED_OUT
      else if (!res.error) return res.data.id
      else failure = classify(res.error, res.headers)
    } catch (err) { failure = thrown(err, 'unknown') }
    if (failure.kind === 'accepted') return null
    // Without a key a second try after "unknown" could be a second email.
    const again = failure.kind === 'busy' || (failure.kind === 'unknown' && !!key)
    if (!again || attempt >= 2) throw new EmailError(`Resend did not accept the email. ${failure.message}`, failure.kind)
    await clock.sleep(Math.min(failure.retryAfterMs ?? 1000 * 2 ** attempt, 5_000))
  }
}

/**
 * Mirror a reader into Resend Audiences, only if RESEND_AUDIENCE_ID is set.
 * Leaving is mirrored too: otherwise a broadcast sent from Resend's own site
 * would still reach people who unsubscribed here. Never throws.
 */
export async function syncToResendAudience(opts: { email: string; firstName?: string; unsubscribed?: boolean; language?: string }) {
  const audienceId = opts.language === 'zh'
    ? (process.env.RESEND_AUDIENCE_ID_ZH || process.env.RESEND_AUDIENCE_ID)
    : (process.env.RESEND_AUDIENCE_ID_EN || process.env.RESEND_AUDIENCE_ID)
  if (!audienceId) return
  try {
    const { contacts } = getResend()
    const res = opts.unsubscribed
      ? await contacts.update({ audienceId, email: opts.email, unsubscribed: true })
      : await contacts.create({ audienceId, email: opts.email, firstName: opts.firstName, unsubscribed: false })
    if (res.error) console.error('[resend-audience] sync refused:', res.error.name)
  } catch (err) {
    console.error('[resend-audience] sync failed:', errorMessage(err))
  }
}
