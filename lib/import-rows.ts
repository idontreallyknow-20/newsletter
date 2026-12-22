// Turns a spreadsheet into rows for /api/subscribers/import. Every column that
// decides whether and how someone is mailed goes along: an old version sent only
// the name and address, which put people who had left back on the list. The
// columns nobody understood are named, so the owner can see what was missed.
export interface ImportRow { email: string; name: string; language: string; frequency: string; status: string }
export interface Sheet { rows: ImportRow[]; /** Columns with something in them that changed nothing. */ unused: string[]; /** Those with fewer than eight different values, and what they are. */ few: { name: string; values: string[] }[]; problems: string[]; /** A stray quotation mark swallowed cells, maybe the one that says somebody left, so this can't be imported. */ broken: boolean }
type Raw = Record<string, unknown>

/** From the one nobody may undo to the one that gets mail. When a file says two things about someone, the first of these wins. */
const STRICT = ['complained', 'bounced', 'unsubscribed', 'archived', 'pending', 'active']
export const strictest = (statuses: string[]): string => STRICT.find(s => statuses.includes(s)) ?? 'active'

// ---- what a column is about ----

/** "Subscribed?", is_subscribed and "Is Subscribed 2" are one name. */
const key = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').replace(/\d+$/, '')
const EMAIL = /^(primary|subscriber|contact|user|customer|member|your)?e?mail(address|value)?$|^(电子)?(邮箱|邮件)(地址)?$/
/** About the person, a web address, an order or a phone: a "no" in there says nothing about this email. */
const ELSE = /name|address$|姓名|link|url|token|order|purchase|refund|booking|event|trial|tax|链接/, PHONE = /sms|phone|mobile|whatsapp|wechat|postal|push|短信|电话|微信/
const skip = (k: string) => EMAIL.test(k) || ELSE.test(k) || (PHONE.test(k) && !/mail/.test(k))

/** Anything in one of these, a date above all, means they left. */
const GONE = /unsub|opt(ed)?out|disabled|deactivat|do(nt|not)(e?mail|contact|send|market|disturb)|^dn[ce]$|suppress|cancel|blocked|blacklist|blocklist|inactive|deleted|d[ée]s(abonn|inscri)|^(removed|left)(at|on|date|time)?$|退订|取消订阅|拒收|停用|黑名单/
/** Mailchimp calls a dead address "cleaned". */
const BOUNCED = /^(e?mail|is|has|hard)*bounced?(at|on|date|time)?$|^clean(ed)?(at|on|date|time|campaign\w*)?$|^退信/, SPAM = /complain|spam|投诉/
/** A "no" in one of these means they never said yes, or took it back. */
const WANTS = /subscribed|subscri(ber|ption|bes?)$|opt(ed)?in|consent|permission|newsletter|marketing|mailinglist|mailable|(accept|allow|receive|want|send|get|can|may|ok|okto)s?(e?mail|contact)|mail(active|enabled|allowed|ok)$|^(is|account|member|user|contact|e?mail)?(active|enabled)$|^(e?mail)?frequency$|订阅|同意|接收/, NOT_WANTS = /source|channel|campaign|score|filter|^activesubscription$/ // Substack's active_subscription says who pays
/** Columns beside the consent itself, where any word is fine. */
const BESIDE = /^marketing$|frequency$|(text|method|form|page|ip)$/
/** Columns about being on a list. Others called "status" or "state" can be about a customer or a province. */
const ABOUT = /^((subscri\w*|e?mail|contact|member\w*|list|marketing|mailing|newsletter|account)*status|(subscri\w*|e?mail|contact|member\w*|list|marketing|newsletter)+state|(订阅|邮件|邮箱|用户)?状态)$/
/** The owner's own words about someone, where "unsubscribed" says something about that one person and "met at the fair" nothing. */
const NOTES = /note|comment|remark|memo|tag|label|group|segment|interest|description|备注|标签|分组/

type Kind = 'gone' | 'bounced' | 'spam' | 'about' | 'wants' | 'beside' | 'other' | null
const kind = (k: string): Kind => skip(k) ? null : GONE.test(k) ? 'gone' : BOUNCED.test(k) ? 'bounced' : SPAM.test(k) && !NOT_WANTS.test(k) ? 'spam' : ABOUT.test(k) ? 'about' : WANTS.test(k) && !NOT_WANTS.test(k) ? BESIDE.test(k) ? 'beside' : 'wants' : 'other'

// ---- what a cell says ----

const FINE = /^(active|subscribed|confirmed|enabled|opted in|valid|verified|yes|true|t|y|1|已订阅|订阅|正常|有效|活跃|已确认|是)$/
const WORDS: [RegExp, string][] = [
  [/^(complained|spam( complaint)?|complaint|marked as spam|abuse( complaint)?)$/, 'complained'], [/^((hard |soft )?bounced?|cleaned)$/, 'bounced'],
  [/^(un ?subscribed?|opt(ed)? ?out|suppressed|not subscribed)$/, 'unsubscribed'], [/^(archived|已归档)$/, 'archived'], [/^(pending|unconfirmed|not confirmed|未确认|待确认)$/, 'pending'],
]
// The same in a sentence: "Unsubscribed in March", "vip, opted out".
const SENTENCES: [RegExp, string][] = [
  [/\b(marked|reported)\b.*\b(spam|junk)\b|\bspam complaint|投诉|垃圾邮件/, 'complained'], [/\bbounced\b|退信/, 'bounced'],
  [/\bun ?subscrib|\bopt(ed|s|ing)? ?out\b|\bdo(es)?(n.t| not) (e ?mail|contact|send|want)|\bremoved? (me|them|from)\b|\bbe (removed|taken off)\b|\bno longer (wants?|subscribed|interested)|\bstop (sending|e ?mailing)|\bcancell?ed (his |her |their |the )?(subscription|newsletter)|\bd[ée]s(abonn|inscri)|退订|取消订阅|不再(接收|订阅)|拒收/, 'unsubscribed'],
]
const STAYED = /\b(never|has(n.t| not)|did(n.t| not)|is(n.t| not)) (un ?subscribed?|opted ?out|bounced)\b|(未|没有?)(退订|取消订阅)/g
function says(v: string): string | null {
  const text = v.replace(/https?:\/\/\S+/gi, ' ').toLowerCase().replace(/[\s_-]+/g, ' ').trim()
  return WORDS.find(([is]) => is.test(text))?.[1] ?? SENTENCES.find(([is]) => is.test(text.replace(STAYED, ' ')))?.[1] ?? null
}
const NO = /^(false|f|n|0|off|none|null|nil|n\/a|-+|0000-00-00.*|(no|not|never)\b.*|(否|无|未|没).*)$/i
/** A yes, a date, a number or how often: nothing in a consent column to worry about. */
const YES = /^((yes|i agree|agreed?|accept(ed|s)?)\b.*|ok(ay)?|on|x|✓|✔|☑|granted|given|allowed|permitted|(single |double )?opt(ed)? in|express(ed)?( consent)?|implied( consent)?|explicit|daily|weekly|monthly|both|all|free|paid|已?(同意|接受|确认订阅)|有|每[天日周月])$/
const DATE = /^[\d\s:.,/+年月日tz-]+( ?[ap]m)?$|^((mon|tue|wed|thu|fri|sat|sun)[a-z]*,? )?(\d{1,2} )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d/
const REFUSED = /^(non\b|declin|den(y|ied)|refus|reject|withdr|revok|expired|disabled|inactive|拒|不)/i

/** On its own in a cell, one of these is about being on a list too, and not about a province. In a tag or a note it says too little. */
const LEFT = /^(cancell?ed|inactive|removed|left|deleted|expired|lapsed|已?(取消|停用|删除|移除|过期|退出))$/
/** Under "Unsubscribed" or "Cancelled", these say that they didn't. */
const STILL = /^(active|subscribed|已订阅|活跃|正常)$/

type Kinds = (name: string) => Kind
const bare = (v: string) => v.toLowerCase().replace(/[\s_-]+/g, ' ').trim()
/** What each column is, going by its name and then by its cells: one "bounced" or "cancelled" under "State" makes that a column about being on the list, for everybody in it. */
function kinds(data: Raw[]): Kinds {
  const is = new Map<string, Kind>()
  for (const row of data) for (const [name, v] of Object.entries(row)) {
    if (!is.has(name)) is.set(name, kind(key(name)))
    const was = is.get(name)
    if ((was === 'other' || was === 'beside') && typeof v === 'string' && !NOTES.test(key(name)) && (says(v) || LEFT.test(bare(v)))) is.set(name, was === 'other' ? 'about' : 'wants')
  }
  return name => is.get(name) ?? null
}

/** A word nobody here knows, in a column that says whether someone wants mail. */
function strange(is: Kind, value: unknown): boolean {
  const v = bare(typeof value === 'string' ? value : '')
  if (!v || (is !== 'about' && is !== 'wants')) return false
  return !says(v) && !FINE.test(v) && !NO.test(v) && !REFUSED.test(v) && (is === 'about' || !(YES.test(v) || DATE.test(v)))
}

/** What one cell makes of someone, or null. A word nobody here knows in a status or consent column keeps them off the list, not on it. */
function verdict(is: Kind, value: unknown): string | null {
  const v = (Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : '').trim()
  if (!v || !is) return null
  if (is === 'gone' || is === 'bounced' || is === 'spam') return NO.test(v) || STILL.test(bare(v)) ? null : is === 'gone' ? says(v) ?? 'unsubscribed' : is === 'spam' ? 'complained' : 'bounced'
  if ((is === 'wants' || is === 'beside') && (NO.test(v) || REFUSED.test(v))) return strictest([says(v) ?? 'unsubscribed', 'unsubscribed'])
  const said = says(v)
  if (is === 'wants' && strange(is, value)) return 'archived'
  return said ?? (is === 'about' && !FINE.test(bare(v)) ? /^never\b/i.test(v) ? 'unsubscribed' : 'archived' : null)
}

const READ: Record<'email' | 'name' | 'first' | 'last' | 'language' | 'frequency', RegExp> = { email: EMAIL, name: /^(full)?name$|^姓名$|^名字$/, first: /^firstname$/, last: /^lastname$/, language: /^(language|lang|locale|语言)$/, frequency: /^frequency$/ }

/** `data` is what Papa.parse returns with header: true. Every column has a say in the status, and the strictest wins. */
export function importRows(data: Raw[], is = kinds(data)): ImportRow[] {
  return data.map(row => {
    const cell = (what: keyof typeof READ) => { for (const [name, v] of Object.entries(row)) if (typeof v === 'string' && v.trim() && READ[what].test(key(name))) return v.trim().replace(/^'(?=[=+\-@])/, ''); return '' }
    const frequency = cell('frequency').toLowerCase()
    return {
      email: cell('email'), name: cell('name') || [cell('first'), cell('last')].filter(Boolean).join(' '),
      language: /^(zh|chinese|中文)/.test(cell('language').toLowerCase()) ? 'zh' : 'en', frequency: /^(daily|both)$/.test(frequency) ? frequency : 'weekly',
      status: strictest(Object.entries(row).flatMap(([name, value]) => verdict(is(name), value) ?? [])),
    }
  }).filter(r => r.email)
}

const EXTRA = '__parsed_extra' // where Papa puts cells past the last heading
const heading = (name: string) => name.trim() || 'one with no heading'
function unusedColumns(data: Raw[], is: Kinds): string[] {
  const names = Array.from(new Set(data.flatMap(row => Object.keys(row)))).filter(n => n !== EXTRA), reads = Object.values(READ)
  return names.filter(n => !reads.some(r => r.test(key(n))) && [null, 'other', 'beside'].includes(is(n)) && data.some(row => String(row[n] ?? '').trim()) && !data.some(row => verdict(is(n), row[n])))
}

/** What is in a column nobody understood. The words may say who left, and only the owner can tell. */
function fewValues(data: Raw[], names: string[]): Sheet['few'] {
  return names.map(n => ({ name: heading(n), values: Array.from(new Set(data.map(row => String(row[n] ?? '').trim()).filter(Boolean))) }))
    .filter(c => c.values.length < 8).map(c => ({ ...c, values: c.values.map(v => v.length > 40 ? `${v.slice(0, 40)}…` : v) }))
}

/** One line for each column with words that keep people off and could mean something else. */
function strangeWords(data: Raw[], is: Kinds): string[] {
  const found = new Map<string, Set<string>>()
  for (const row of data) for (const [name, v] of Object.entries(row)) if (strange(is(name), v)) found.set(name, (found.get(name) ?? new Set()).add(String(v).trim().slice(0, 40)))
  return Array.from(found, ([name, words]) => {
    const all = Array.from(words, w => `“${w}”`), more = all.length - 3, under = `${all.slice(0, 3).join(', ')}${more > 0 ? ` and ${more} more` : ''} under “${name.trim()}”`
    return Array.from(words).every(w => LEFT.test(bare(w))) ? `This page takes ${under} to mean they left, so those people get no mail. If it’s about something else, take that column out and pick the file again.`
      : `This page doesn’t know what ${under} means, so those people get no mail. If it means yes, write “yes” there and pick the file again.`
  })
}

/** Papa counts the rows with the heading as row 0 for a quotation mark, and without it for everything else. */
function problem(e: { type: string; code: string; row?: number }): string | null {
  const row = e.row ?? 0
  return e.code === 'MissingQuotes' ? `A quotation mark near row ${row + 1} is never closed, so everyone after it is missing.`
    : e.type === 'Quotes' ? `A quotation mark near row ${row + 1} is in the wrong place, so people around it may be missing.`
    : e.code === 'TooFewFields' ? `Row ${row + 2} has fewer cells than there are headings.`
    : e.code === 'TooManyFields' ? `Row ${row + 2} has more cells than there are headings.` : null
}

/**
 * Older Excel saves in Windows' own alphabet, which is not valid UTF-8: the
 * Chinese one or the Western one. The é of Renée and the e after it also make a
 * Chinese character, so one stuck to a Latin letter on its own doesn't count.
 */
function decode(bytes: Uint8Array): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { /* not UTF-8 */ }
  const chinese = new TextDecoder('gb18030').decode(bytes), han = chinese.match(/\p{Script=Han}/gu)?.length ?? 0
  const stuck = chinese.match(/(?<=[a-z])(?<!\p{Script=Han})\p{Script=Han}(?!\p{Script=Han})|(?<!\p{Script=Han})\p{Script=Han}(?=[a-z])/giu)?.length ?? 0
  return !chinese.includes('\ufffd') && han > stuck * 2 ? chinese : new TextDecoder('windows-1252').decode(bytes)
}

/** A file from the owner's computer. Nothing it loses on the way is lost quietly. */
export async function openSheet(bytes: Uint8Array): Promise<Sheet> {
  const text = decode(bytes)
  const { data, errors } = (await import('papaparse')).default.parse<Raw>(text, { header: true, skipEmptyLines: true })
  const is = kinds(data), rows = importRows(data, is), blank = data.length - rows.length, unused = unusedColumns(data, is)
  return { rows, unused: unused.map(heading), few: fewValues(data, unused), broken: errors.some(e => e.type === 'Quotes'), problems: [...strangeWords(data, is), ...new Set(errors.flatMap(e => problem(e) ?? [])), ...(blank ? [`${blank} ${blank === 1 ? 'row has' : 'rows have'} no email address.`] : [])] }
}
