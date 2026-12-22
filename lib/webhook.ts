// Resend signs its webhooks the Svix way: HMAC-SHA256 over "id.timestamp.body",
// keyed with the base64 part of the whsec_ secret.
import { createHmac, timingSafeEqual } from 'crypto'

const TOLERANCE_S = 300

export function verifyWebhook(headers: Headers, body: string, secret: string | undefined, now = Date.now()): boolean {
  const key = Buffer.from((secret ?? '').trim().replace(/^whsec_/, ''), 'base64')
  if (key.length < 16) return false // no secret, no entry
  const id = headers.get('svix-id'), time = headers.get('svix-timestamp'), signatures = headers.get('svix-signature')
  if (!id || !time || !signatures || !/^\d+$/.test(time)) return false
  if (Math.abs(now / 1000 - Number(time)) > TOLERANCE_S) return false // an old request, replayed
  const expected = createHmac('sha256', key).update(`${id}.${time}.${body}`).digest()
  // More than one signature arrives while a secret is being rotated.
  return signatures.split(' ').some(s => {
    const [version, value] = s.split(',')
    if (version !== 'v1' || !value) return false
    const actual = Buffer.from(value, 'base64')
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  })
}
