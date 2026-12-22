import { createHmac, timingSafeEqual } from 'crypto'

/** Derive a deterministic session token from the admin password (never stores the password itself). */
export function deriveSessionToken(password: string): string {
  return createHmac('sha256', password).update('nhq_session_v1').digest('hex')
}

/** Sign an email address for use in unsubscribe / preferences URLs. */
export function signEmailToken(email: string, secret: string): string {
  return createHmac('sha256', secret).update(email.toLowerCase()).digest('hex')
}

/** Verify a signed email token using constant-time comparison. */
export function verifyEmailToken(email: string, token: string, secret: string): boolean {
  try {
    const expected = Buffer.from(signEmailToken(email, secret), 'hex')
    const actual = Buffer.from(token, 'hex')
    if (actual.length !== expected.length) return false
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

/**
 * Sign a one-off action such as "skip:2026-09-05". The action string carries
 * the date, so a leaked link only ever works for that one day.
 */
export function signActionToken(action: string, secret: string): string {
  return createHmac('sha256', secret).update(`action:${action}`).digest('hex')
}

export function verifyActionToken(action: string, token: string, secret: string): boolean {
  try {
    const expected = Buffer.from(signActionToken(action, secret), 'hex')
    const actual = Buffer.from(token, 'hex')
    if (actual.length !== expected.length) return false
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

/**
 * Permission to put one address on the list with these settings, until `exp`.
 * The whole grant is inside the signature, so nobody can swap the address,
 * stretch the date or turn an undo into a signup.
 */
export interface Grant {
  purpose: 'confirm' | 'return' | 'undo'
  email: string
  language: 'en' | 'zh'
  frequency: 'daily' | 'weekly' | 'both'
  /** Milliseconds since 1970. */
  exp: number
}

function grantMac(payload: string, secret: string) {
  return createHmac('sha256', secret).update(`grant:v1:${payload}`).digest()
}

export function signGrant(grant: Grant, secret: string): string {
  const payload = Buffer.from(JSON.stringify([grant.purpose, grant.email.toLowerCase(), grant.language, grant.frequency, grant.exp])).toString('base64url')
  return `${payload}.${grantMac(payload, secret).toString('base64url')}`
}

export function readGrant(token: string, secret: string, now: number): Grant | null {
  try {
    const [payload, mac] = token.replace(/\s+/g, '').split('.')
    const actual = Buffer.from(mac, 'base64url'), expected = grantMac(payload, secret)
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
    const [purpose, email, language, frequency, exp] = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (typeof exp !== 'number' || exp < now) return null
    return { purpose, email, language, frequency, exp }
  } catch {
    return null
  }
}
