// Every address an email can point at, in one place.
import { normalizeEmail } from '@/lib/validate-email'
import { signReader, signReaderGrant, verifyReader } from '@/lib/secret'
import type { Grant } from '@/lib/token'

const DAY = 86_400_000
export const CONFIRM_DAYS = 7

export function readerLinks(email: string, baseUrl: string) {
  const q = `email=${encodeURIComponent(email)}&token=${signReader(email)}`
  return {
    /** Shows a page with one button. */
    unsubscribe: `${baseUrl}/unsubscribe?${q}`,
    preferences: `${baseUrl}/preferences?${q}`,
    /** For the List-Unsubscribe header. Mail apps POST to it; opening it shows the page. */
    oneClick: `${baseUrl}/api/unsubscribe?${q}`,
  }
}

/** The language is also outside the signature, and before it, so a link that has expired or lost its end still opens in it. */
export function grantLink(baseUrl: string, grant: Omit<Grant, 'exp'>): string {
  return `${baseUrl}/confirm?${grant.language === 'zh' ? 'lang=zh&' : ''}t=${signReaderGrant({ ...grant, exp: Date.now() + CONFIRM_DAYS * DAY })}`
}

/** After leaving, one hour to change your mind without another email. */
export const undoToken = (reader: Omit<Grant, 'exp' | 'purpose'>) => signReaderGrant({ ...reader, purpose: 'undo', exp: Date.now() + 3_600_000 })

/**
 * The address in a signed link, or '' if the signature does not match it.
 * Tries the forms a link can arrive in: some rewriters turn the + of
 * ada+news@example.com into a space, and older links carry international
 * domains unconverted.
 */
export function readerFromLink(params: { get(name: string): string | null }): { email: string; token: string } | null {
  const raw = params.get('email') ?? '', token = params.get('token') ?? ''
  if (raw.length > 400) return null
  const plus = raw.trim().replace(/ /g, '+')
  for (const email of [normalizeEmail(raw), normalizeEmail(plus), raw.trim().toLowerCase()]) {
    if (email && verifyReader(email, token)) return { email, token }
  }
  return null
}
