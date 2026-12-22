// The key that signs every link in every email.
//
// It used to fall back to the dashboard password and then to an empty string.
// An empty key lets anyone forge a link. A password as the key lets anyone who
// holds one email guess at the password offline. So: signing needs
// EMAIL_TOKEN_SECRET and throws without it, which stops a send before the first
// email and tells the owner why. Links signed with the password in the past are
// still accepted, because they are in people's inboxes, and the law keeps an
// unsubscribe link alive for at least 60 days.
import { signEmailToken, verifyEmailToken, signActionToken, verifyActionToken, signGrant, readGrant, type Grant } from '@/lib/token'

export class MissingSecretError extends Error {
  constructor() { super('EMAIL_TOKEN_SECRET is not set. Add it in Vercel (a long random string), then run the job again. No email can be signed without it.') }
}

export function signingSecret(): string {
  const secret = process.env.EMAIL_TOKEN_SECRET?.trim()
  if (!secret) throw new MissingSecretError()
  return secret
}

/** Keys accepted when checking a link. Never contains an empty string. */
function acceptedSecrets(): string[] {
  return [process.env.EMAIL_TOKEN_SECRET?.trim(), process.env.EMAIL_TOKEN_SECRET, process.env.DASHBOARD_PASSWORD]
    .filter((s): s is string => !!s && s.trim().length > 0)
}

/** Mail programs wrap long links and add stray characters. Keep the 64 hex digits. */
export function cleanToken(token: string | null | undefined): string {
  return /^[0-9a-f]{64}/i.exec((token ?? '').replace(/=?[\s\u200b]+/g, ''))?.[0].toLowerCase() ?? ''
}

export const signReader = (email: string) => signEmailToken(email, signingSecret())
export function verifyReader(email: string, token: string): boolean {
  const clean = cleanToken(token)
  return !!email && !!clean && acceptedSecrets().some(s => verifyEmailToken(email, clean, s))
}

export const signAction = (action: string) => signActionToken(action, signingSecret())
export function verifyAction(action: string, token: string): boolean {
  const clean = cleanToken(token)
  return !!clean && acceptedSecrets().some(s => verifyActionToken(action, clean, s))
}

export const signReaderGrant = (grant: Grant) => signGrant(grant, signingSecret())
/** New kind of link, so nothing old needs the password. With `now` at 0 it also reads one that has expired: what it was for, never permission. */
export function verifyReaderGrant(token: string, now = Date.now()): Grant | null {
  const secret = process.env.EMAIL_TOKEN_SECRET?.trim()
  return secret ? readGrant(token, secret, now) : null
}
