// What the Settings page may change, what each value must look like, and what
// is still missing. Anything not listed here is ignored when it is posted.
import { isValidEmail, normalizeEmail } from '@/lib/validate-email'

/** The first `max` characters, never half of an emoji. */
export const cut = (text: string, max: number): string => text.slice(0, max).replace(/[\ud800-\udbff]$/, '')

/** One line, no control characters: safe in an email header. */
export function oneLine(value: unknown, max = 300): string {
  return typeof value === 'string' ? cut(value.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s{2,}/g, ' ').trim(), max) : ''
}

type Check = (value: unknown) => string | null // null = not acceptable
const text = (max: number): Check => v => typeof v === 'string' ? oneLine(v, max) : null
const flag: Check = v => v === true || v === 'true' ? 'true' : v === false || v === 'false' || v === '' ? 'false' : null
const address: Check = v => {
  if (typeof v !== 'string') return null
  const email = normalizeEmail(v)
  return email === '' || isValidEmail(email) ? email : null
}

export const EDITABLE_SETTINGS: Record<string, Check> = {
  newsletter_name: text(80),
  newsletter_description: text(300),
  from_name: text(80),
  from_email: address,
  owner_email: address,
  /** Where a reader's reply goes. Emails only invite replies when this is set. */
  reply_to: address,
  /** Printed in every footer. A PO box or mailbox service, never a home. */
  mailing_address: text(300),
  double_opt_in: flag,
  autosend_enabled: flag,
  ai_drafts: flag,
  schedule_frequency: v => v === 'daily' || v === 'weekdays' || v === 'weekly' || v === 'manual' ? v : null,
  schedule_day: v => /^[0-6]$/.test(String(v)) ? String(v) : null,
}

export interface SettingsWarning { key: string; message: string }

export function settingsWarnings(s: Record<string, string>): SettingsWarning[] {
  const w: SettingsWarning[] = []
  if (!process.env.EMAIL_TOKEN_SECRET?.trim()) w.push({ key: 'EMAIL_TOKEN_SECRET', message: 'EMAIL_TOKEN_SECRET is not set in Vercel. Nothing can be sent until it is.' })
  if (!process.env.RESEND_API_KEY) w.push({ key: 'RESEND_API_KEY', message: 'RESEND_API_KEY is not set in Vercel. Nothing can be sent until it is.' })
  if (!s.mailing_address) w.push({ key: 'mailing_address', message: 'No mailing address in the email footer. Canadian and US email law ask for one. Use a PO box or a mailbox service, not a home address.' })
  if (!s.reply_to) w.push({ key: 'reply_to', message: 'No reply address. Emails will not invite replies until you add an inbox you read.' })
  if ((s.from_email || process.env.FROM_EMAIL || '').endsWith('@resend.dev')) w.push({ key: 'from_email', message: 'The from address is still Resend\u2019s test address. It only reaches your own inbox.' })
  if (/@(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton|protonmail|gmx|qq|163|126)\.[a-z.]+$/i.test(s.from_email || process.env.FROM_EMAIL || '')) w.push({ key: 'from_email', message: 'The from address is a personal mailbox. Resend refuses to send from one, so nothing goes out. Use an address on your own domain.' })
  if (!process.env.RESEND_WEBHOOK_SECRET) w.push({ key: 'RESEND_WEBHOOK_SECRET', message: 'Bounces and spam complaints are not being recorded. Add the Resend webhook and its secret.' })
  return w
}
