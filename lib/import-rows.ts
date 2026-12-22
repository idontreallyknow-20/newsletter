// Turns a spreadsheet into rows for /api/subscribers/import. Every column that
// decides whether and how someone is mailed goes along: an old version sent only
// the name and address, which put people who had left back on the list.
export interface ImportRow { email: string; name: string; language: string; frequency: string; status: string }

const FINE = ['', 'active', 'subscribed', 'confirmed', 'enabled']
const LEFT: Record<string, string> = { unsubscribed: 'unsubscribed', 'opted out': 'unsubscribed', bounced: 'bounced', cleaned: 'bounced', complained: 'complained', spam: 'complained', archived: 'archived', pending: 'pending', unconfirmed: 'pending' }

/** `data` is what Papa.parse returns with header: true and lower-case headers. */
export function importRows(data: Record<string, string | undefined>[]): ImportRow[] {
  const cell = (row: Record<string, string | undefined>, ...names: string[]) => { for (const n of names) { const v = row[n]?.trim(); if (v) return v.replace(/^'(?=[=+\-@])/, '') } return '' }
  return data.map(row => {
    const status = cell(row, 'status', 'state').toLowerCase(), language = cell(row, 'language', 'lang', 'locale').toLowerCase(), gone = /^(true|yes|1)$/i.test(cell(row, 'unsubscribed'))
    return {
      email: cell(row, 'email', 'email address', 'e-mail'),
      name: cell(row, 'name', 'full name') || [cell(row, 'first name', 'first_name'), cell(row, 'last name', 'last_name')].filter(Boolean).join(' '),
      language: /^(zh|chinese|中文)/.test(language) ? 'zh' : 'en',
      frequency: /^(daily|both)$/.test(cell(row, 'frequency').toLowerCase()) ? cell(row, 'frequency').toLowerCase() : 'weekly',
      // A word nobody here knows means they stay off the list, not on it.
      status: gone ? 'unsubscribed' : LEFT[status] ?? (FINE.includes(status) ? 'active' : 'archived'),
    }
  }).filter(r => r.email)
}
