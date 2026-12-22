// Turns a spreadsheet into rows for /api/subscribers/import. Every column that
// decides whether and how someone is mailed goes along: an old version sent only
// the name and address, which put people who had left back on the list.
export interface ImportRow { email: string; name: string; language: string; frequency: string; status: string }

const FINE = ['', 'active', 'subscribed', 'confirmed', 'enabled']
const LEFT: Record<string, string> = { unsubscribed: 'unsubscribed', 'opted out': 'unsubscribed', bounced: 'bounced', cleaned: 'bounced', complained: 'complained', spam: 'complained', archived: 'archived', pending: 'pending', unconfirmed: 'pending' }

// Every export names it differently: unsubscribed, unsubscribed_at, UNSUB_TIME, opted out, opt-out date.
const GONE = /unsub|opt(ed)?[\s_-]*out/, WANTS = /^(is[\s_-]*)?subscribed$|^opt(ed)?[\s_-]*in$/, NOT_ABOUT = /link|url|token/
const NO = /^(false|no|n|0|never|none|null|n\/a|-+)$/i
/** Anything in such a column, a date above all, means they left. */
const hasLeft = (row: Record<string, string | undefined>) => Object.entries(row).some(([name, value]) => {
  const v = typeof value === 'string' ? value.trim() : ''
  return !!v && !NOT_ABOUT.test(name) && (GONE.test(name) ? !NO.test(v) : WANTS.test(name) && NO.test(v))
})

/** `data` is what Papa.parse returns with header: true and lower-case headers. */
export function importRows(data: Record<string, string | undefined>[]): ImportRow[] {
  const cell = (row: Record<string, string | undefined>, ...names: string[]) => { for (const n of names) { const v = row[n]?.trim(); if (v) return v.replace(/^'(?=[=+\-@])/, '') } return '' }
  return data.map(row => {
    const status = cell(row, 'status', 'state').toLowerCase(), language = cell(row, 'language', 'lang', 'locale').toLowerCase()
    return {
      email: cell(row, 'email', 'email address', 'e-mail'),
      name: cell(row, 'name', 'full name') || [cell(row, 'first name', 'first_name'), cell(row, 'last name', 'last_name')].filter(Boolean).join(' '),
      language: /^(zh|chinese|中文)/.test(language) ? 'zh' : 'en',
      frequency: /^(daily|both)$/.test(cell(row, 'frequency').toLowerCase()) ? cell(row, 'frequency').toLowerCase() : 'weekly',
      // A word nobody here knows means they stay off the list, not on it.
      status: hasLeft(row) ? 'unsubscribed' : LEFT[status] ?? (FINE.includes(status) ? 'active' : 'archived'),
    }
  }).filter(r => r.email)
}
