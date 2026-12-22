// Turns a spreadsheet into rows for /api/subscribers/import. Every column that
// decides whether and how someone is mailed goes along: an old version sent only
// the name and address, which put people who had left back on the list.
export interface ImportRow { email: string; name: string; language: string; frequency: string; status: string }

/** From the one nobody may undo to the one that gets mail. When a file says two things about someone, the first of these wins. */
const STRICT = ['complained', 'bounced', 'unsubscribed', 'archived', 'pending', 'active']
export const strictest = (statuses: string[]): string => STRICT.find(s => statuses.includes(s)) ?? 'active'

const FINE = /^(active|subscribed|confirmed|enabled|opted in|valid|verified|yes|true|1)?$/
const LEFT: [RegExp, string][] = [
  [/^(complained|spam( complaint)?|complaint|marked as spam|abuse( complaint)?)$/, 'complained'], [/^((hard |soft )?bounced?|cleaned)$/, 'bounced'],
  [/^(un ?subscribed?|opt(ed)? ?out)$/, 'unsubscribed'], [/^archived$/, 'archived'], [/^(pending|unconfirmed|not confirmed)$/, 'pending'],
]
const word = (v: string) => v.trim().toLowerCase().replace(/[\s_-]+/g, ' ')
const known = (v: string): string | null => LEFT.find(([is]) => is.test(word(v)))?.[1] ?? null
/** Columns about being on a list. Others called "status" or "state" can be about an order or a province. */
const ABOUT = /^(status|(subscri\w*|e-?mail|contact|member\w*|list|marketing|newsletter)[\s_-]*(status|state))$/, PERSON = /name|mail address|^e-?mail$|^email address$/
const BOUNCED = /^(hard[\s_-]*)?bounced/, SPAM = /^complain|spam/

// Every export names it differently: unsubscribed, unsubscribed_at, UNSUB_TIME, opted out, opt-out date.
const GONE = /unsub|opt(ed)?[\s_-]*out/, WANTS = /^(is[\s_-]*)?subscribed$|^opt(ed)?[\s_-]*in$/, NOT_ABOUT = /link|url|token/
const NO = /^(false|no|n|0|never|none|null|n\/a|-+)$/i
/** Every column has a say, and the strictest wins. Anything in an "unsubscribed" column, a date above all, means they left. */
const statusOf = (row: Record<string, string | undefined>) => strictest(Object.entries(row).flatMap(([name, value]) => {
  const v = typeof value === 'string' ? value.trim() : ''
  if (!v || NOT_ABOUT.test(name) || PERSON.test(name)) return []
  if (GONE.test(name)) return NO.test(v) ? [] : ['unsubscribed']
  if (WANTS.test(name) && NO.test(v)) return ['unsubscribed']
  if (BOUNCED.test(name) && !NO.test(v)) return ['bounced']
  if (SPAM.test(name) && !/score/.test(name) && !NO.test(v)) return ['complained']
  // A word nobody here knows means they stay off the list, not on it.
  return known(v) ?? (ABOUT.test(name) && !FINE.test(word(v)) ? 'archived' : [])
}))

/** `data` is what Papa.parse returns with header: true and lower-case headers. */
export function importRows(data: Record<string, string | undefined>[]): ImportRow[] {
  const cell = (row: Record<string, string | undefined>, ...names: string[]) => { for (const n of names) { const v = row[n]?.trim(); if (v) return v.replace(/^'(?=[=+\-@])/, '') } return '' }
  return data.map(row => {
    const language = cell(row, 'language', 'lang', 'locale').toLowerCase()
    return {
      email: cell(row, 'email', 'email address', 'e-mail'),
      name: cell(row, 'name', 'full name') || [cell(row, 'first name', 'first_name'), cell(row, 'last name', 'last_name')].filter(Boolean).join(' '),
      language: /^(zh|chinese|中文)/.test(language) ? 'zh' : 'en',
      frequency: /^(daily|both)$/.test(cell(row, 'frequency').toLowerCase()) ? cell(row, 'frequency').toLowerCase() : 'weekly',
      status: statusOf(row),
    }
  }).filter(r => r.email)
}
