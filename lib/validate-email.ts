// Address handling shared by the forms (in the browser) and the API.

/**
 * The one form an address is stored, looked up and signed in. Also takes what
 * people paste: "Ada Lovelace <ada@example.com>", mailto: links, full-width @
 * and dots from a Chinese keyboard, and invisible characters from copied text.
 */
export function normalizeEmail(email: unknown): string {
  if (typeof email !== 'string' || email.length > 1000) return ''
  let e = email.normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').replace(/\u3002/g, '.').trim()
  // A line break inside an address is someone trying to add a header.
  if (/[\r\n\0]/.test(e)) return ''
  const pasted = /^[^<>]*<([^<>]+)>$/.exec(e)
  if (pasted) e = pasted[1].trim()
  e = e.replace(/^mailto:/i, '').toLowerCase()
  const at = e.lastIndexOf('@')
  if (at > 0 && /[^\x00-\x7f]/.test(e.slice(at + 1))) {
    // bücher.de and xn--bcher-kva.de are one mailbox. Store the form mail servers use.
    try { e = e.slice(0, at + 1) + new URL(`http://${e.slice(at + 1)}`).hostname } catch { return e }
  }
  return e
}

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 254) return false
  const at = email.lastIndexOf('@')
  if (at < 1 || email.indexOf('@') !== at) return false
  const local = email.slice(0, at), domain = email.slice(at + 1)
  if (new TextEncoder().encode(local).length > 64) return false // RFC 5321, in bytes
  // ASCII only: mailboxes with other letters before the @ exist, but few mail systems can deliver to them.
  if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local)) return false
  if (domain.length > 253) return false
  const labels = domain.split('.')
  if (labels.length < 2 || !labels.every(l => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(l))) return false
  return /^([a-z]{2,}|xn--[a-z0-9-]+)$/i.test(labels[labels.length - 1])
}

const COMMON = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.ca', 'icloud.com', 'live.com', 'live.ca', 'hotmail.ca', 'rogers.com', 'bell.net', 'sympatico.ca', 'protonmail.com', 'proton.me', 'qq.com', '163.com', '126.com']
// The countries where the big four hand out addresses under the national ending.
const NATIONAL = {
  yahoo: 'ae at be bg ch cl cn co.id co.il co.in co.jp co.kr co.nz co.th co.uk co.za com.ar com.au com.br com.cn com.co com.hk com.mx com.my com.pe com.ph com.sg com.tr com.tw com.ve com.vn cz de dk ee es fi fr gr hr hu ie in it lt lv nl no pl pt ro rs se si sk',
  hotmail: 'be ch cl co.il co.in co.jp co.kr co.nz co.th co.uk co.za com.ar com.au com.br com.hk com.tr com.tw com.vn cz de dk es fi fr gr hu it lt lv my nl no ph rs se sg sk',
  live: 'at be cl cn co.kr co.uk co.za com.ar com.au com.mx com.my com.ph com.pt com.sg de dk fi fr hk ie in it jp nl no ru se',
  outlook: 'at be cl co.id co.il co.th com.ar com.au com.br com.gr com.tr com.vn cz de dk es fr hu ie in it jp kr lv my ph pt sa sg sk',
}
// Real domains that sit a letter or two away from a common one.
const REAL = new Set([...Object.entries(NATIONAL).flatMap(([name, ends]) => ends.split(' ').map(e => `${name}.${e}`)), 'mail.com', 'gmx.com', 'email.com', 'ymail.com', 'aol.com', 'me.com', 'mac.com', 'msn.com', 'qq.com', 'yahoo.co', 'live.co', 'foxmail.com', 'sina.com', 'sohu.com', 'hey.com', 'pm.me', 'mail.ca', 'live.cm', 'outlook.co', '139.com', '189.cn', 'bell.ca', 'protonmail.ch'])

/** Edits needed to turn a into b, counting two swapped letters as one. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}

/**
 * "Did you mean ada@gmail.com?" for gmial.com, gmail,com, gmail.con and friends.
 * Only a suggestion: the form offers it, nothing is ever blocked or changed.
 */
export function suggestEmail(input: string): string | null {
  const email = normalizeEmail(input)
  const at = email.lastIndexOf('@')
  if (at < 1 || email.indexOf('@') !== at) return null
  const local = email.slice(0, at)
  const domain = email.slice(at + 1).replace(/[,;]/g, '.').replace(/\.{2,}/g, '.').replace(/^\.|\.$/g, '')
  if (!domain) return null
  let best = domain
  if (!COMMON.includes(domain) && !REAL.has(domain)) {
    const near = COMMON.map(d => ({ d, n: distance(domain, d) })).filter(x => x.n <= (x.d.length > 7 ? 2 : 1)).sort((a, b) => a.n - b.n)[0]
    if (near) best = near.d
  }
  const fixed = `${local}@${best}`
  return fixed !== email && isValidEmail(fixed) ? fixed : null
}
