import type { Lang } from '@/lib/copy'
import { sentences } from '@/lib/frontpage'

/** What the search box looks through, one file per language. Nobody downloads it until they search. */
export interface Found { title: string; href: string; date: string; figure: string | null; heads: string; text: string }
export interface FoundWord { term: string; meaning: string; href: string }
export interface Index { issues: Found[]; words: FoundWord[] }

export const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’']/g, '')

const HAN = /[\u3400-\u9fff]/
const MONTHS = ['jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?', 'sept?(?:ember)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?']
const NTH = '(\\d{1,2})(?:st|nd|rd|th)?(?!\\d|[a-z%]|[.,]\\d|\\s?[%万亿])'
const DAYS = new RegExp(`(?<![a-z\\d])(?:(${MONTHS.join('|')})\\.?\\s+${NTH}|(?<![\\d.,$]\\s?)${NTH}\\s+(?:of\\s+)?(${MONTHS.join('|')})(?![a-z]))|(?:(\\d{4})年)?(?<!\\d)(\\d{1,2})月(\\d{1,2})[日号]`, 'g')
const DAY = /^(\d{1,2})月(\d{1,2})日$/
const HAN_MONTHS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']
const MONTH = new RegExp(`^(?:(\\d{1,2})月|${MONTHS.map(m => `(${m})`).join('|')})$`)
/** Which month a word is, 1 to 12: dec, december and 12月 are 12. */
const monthOf = (w: string) => { const m = MONTH.exec(w); return m ? Number(m[1]) || m.slice(2).findIndex(Boolean) + 1 : 0 }
/** Names an issue prints one way and readers type another, in either language. A hyphen stands for the space. */
const NAMES = [
  ['nvidia', 'nvda', '英伟达', '辉达'], ['inflation', '通胀', '通货膨胀'], ['macklem', '麦克勒姆'], ['ai', 'artificial-intelligence', '人工智能'], ['cpi', '消费者物价指数', '消费者价格指数'],
  ['boc', 'bank-of-canada', '加拿大央行', '加拿大银行', '加央行'], ['fed', 'federal-reserve', '美联储', '联储'], ['statcan', 'statistics-canada', '加拿大统计局'], ['huawei', '华为'], ['trump', '特朗普', '川普'],
  ['tsla', 'tesla', '特斯拉'], ['goog', 'googl', 'google', 'alphabet', '谷歌'], ['msft', 'microsoft', '微软'], ['amzn', 'amazon', '亚马逊'], ['aapl', 'apple', '苹果'], ['tsm', 'tsmc', '台积电'],
  ['央行', 'central-bank', 'bank-of-canada', 'federal-reserve'], ['china', 'chinese', '中国'], ['chip', 'chips', '芯片'], ['tariff', 'tariffs', '关税'], ['home-prices', 'home-price', 'house-prices', 'house-price', '房价'], ['unemployment', 'jobless', '失业', '失业率'],
  ['gpt', 'chatgpt', 'chat-gpt'], ['data-centre', 'data-center', 'data-centres', 'data-centers', '数据中心'],
]
const names = (w: string) => NAMES.find(n => n.includes(w)) ?? [w]
const LONG = new RegExp(`(?<![a-z])(?:${NAMES.flat().filter(n => n.includes('-')).join('|').replace(/-/g, '\\s+')})(?![a-z])`, 'g')
const SAID = new RegExp(`(${NAMES.flat().filter(n => HAN.test(n)).sort((a, b) => b.length - a.length).join('|')})`)
/** A month beside a day is one date, whichever language and order it is typed in: december 9, 9 Dec, 12/9 and 12月9号 are all 12月9日. A Chinese month on its own is a word of its own. */
const dated = (s: string) => s.replace(/(十[一二]?|[一二三四五六七八九])月/g, (_, n) => `${HAN_MONTHS.indexOf(n) + 1}月`).replace(/(?<![\d/.,$-])(?:(\d{4})\/)?(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/(\d{4}))?(?![\d/%])/g, (_, y, m, d, y2) => ` ${y ?? y2 ?? ''} ${Number(m)}月${Number(d)}日 `).replace(DAYS, (all, m1, d1, d2, m2, y, m3, d3) => {
  const m = m3 ? Number(m3) : MONTHS.findIndex(x => new RegExp(`^${x}$`).test(m1 ?? m2)) + 1, d = Number(d1 ?? d2 ?? d3)
  return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? ` ${y ?? ''} ${m}月${d}日 ` : all
}).replace(/(?:(\d{4})年)?(?<!\d)(1[0-2]|0?[1-9])月份?(?!\d)/g, (_, y, m) => ` ${y ?? ''} ${Number(m)}月 `)
/** The words someone typed. Quotes and full stops around a word are dropped, "A.I." is "ai", and the comma in 6,000 stays. */
export const asked = (q: string) => dated(fold(q)).replace(LONG, n => n.replace(/\s+/g, '-')).split(/(?:[\s，。、]|(?<!\d),|,(?!\d{1,3}(?!\d)))+/).filter(Boolean).map(w => /^(?:[a-z]\.)+[a-z]?$/.test(w) ? w.replace(/\./g, '') : w.replace(/^["“”(]+(?=.)|(?<=[^"“”()?!:;.])["“”)?!:;.]+$/g, ''))

/** The same words with every run of Chinese cut into its own words: 央行加息 is 央行 and 加息. */
function cut(words: string[], join: boolean): string[] {
  const zh = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'word' }) : null
  return words.flatMap(w => {
    if (!HAN.test(w) || w.length < 3 || DAY.test(w) || monthOf(w) || names(w).length > 1) return [w]
    const parts = zh ? [...zh.segment(w)].filter(p => p.isWordLike).map(p => p.segment) : w.match(/[\u3400-\u9fff]{1,2}|[^\u3400-\u9fff]+/g) ?? [w]
    // The cutter does not know 加息 and gives 加 and 息, so single characters side by side are tried as one word first, and then two by two. One character alone is in nearly every issue.
    const out: string[] = []
    let run = false
    for (const p of parts) {
      const one = HAN.test(p) && p.length === 1
      if (one && /[的了和与在是吗呢]/.test(p)) { run = false; continue }
      if (one && run && (join || out.at(-1)!.length < 2)) out[out.length - 1] += p; else out.push(p)
      run = one
    }
    return out
  })
}

/** The words as typed or, when nothing holds those, the words inside them. */
export function choose(q: string, any: (hit: (folded: string) => boolean) => boolean): string[] {
  // Three letters nothing holds as a word are the start of one still being typed: "inf" is on its way to inflation.
  const typed = asked(q).map(w => (/^[a-z]{1,3}$/.test(w) && !any(matcher([w])) ? `${w}*` : w))
  if (!typed.some(w => HAN.test(w)) || any(matcher(typed))) return typed
  return [cut(typed, true), cut(typed, false), cut(typed.flatMap(w => w.split(SAID)).filter(Boolean), true)].find(words => words.length && any(matcher(words))) ?? typed
}

const safe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** One word and its plural, whichever of the two was typed: taxes and tax, companies and company, but series stays series. */
function stem(w: string): string {
  if (!/^[a-z]{4,}s$/.test(w) || /(?:ss|us|is)$/.test(w) || w === 'news') return safe(w)
  if (/ies$/.test(w)) return `${w.slice(0, -3)}(?:y|ie)`
  return w.replace(/(x|ch|sh|ss)es$|s$/, '$1')
}
/** Printed the Canadian way, typed either way. */
const spelled = (w: string) => w.replace(/^cent(?:er|re)$/, 'cent(?:er|re)').replace(/^(lab|fav|neighb|col|harb|hon|behavi)ou?r/, '$1ou?r')
const END = '(?![\\da-z]|,\\d|\\s?[万亿])'
const thousands = (n: string) => n.replace(/\B(?=(\d{3})+(?!\d))/g, ',?')
/** 24,000 is also 24000 and 2.4万, whichever way it was typed. Typed in full, with its commas, it is not the start of a longer number. */
function number(w: string): string {
  const [, n, unit, rest] = /^([\d,]*\d(?:\.\d+)?)([万亿]?)(.*)$/.exec(w)!
  const whole = /^\d{1,3}(?:,\d{3})+$/.test(n)
  if (n.includes(',') && !whole) return safe(w)
  const plain = n.replace(/,/g, ''), value = Math.round(Number(plain) * (unit === '万' ? 1e4 : unit ? 1e8 : 1))
  const forms = [unit ? `${safe(n)}\\s?${unit}` : `${thousands(plain).replace('.', '\\.')}${whole ? END : ''}`]
  if (unit) forms.push(`${thousands(String(value))}${END}`)
  else if (value >= 1e4 && !n.includes('.')) forms.push(value >= 1e8 ? `${safe(String(value / 1e8))}\\s?亿` : `${safe(String(value / 1e4))}\\s?万`)
  return `(?:${forms.join('|')})${safe(rest)}`
}
/**
 * A Latin word has to start where a word starts, so "AI" does not find "said".
 * Chinese has no such edge. A hyphen may be a space, and short letters may have
 * full stops, so "interest-rate" finds "interest rate" and "us" finds "U.S."
 * Three letters or fewer are a whole word, so "AI" is not "Air", and a number
 * does not start inside another, so "25%" is not in "2.25%".
 */
function pattern(w: string, tail = ''): string {
  const forms = names(w).map(n => one(n) + (/^[a-z]/.test(n) ? tail : ''))
  return forms.length > 1 ? `(?:${forms.join('|')})` : forms[0]
}
function one(w: string): string {
  const day = DAY.exec(w)
  if (day) return `(?:-${day[1].padStart(2, '0')}-${day[2].padStart(2, '0')}(?!\\d)|(?<![a-z])${MONTHS[Number(day[1]) - 1]}\\.?\\s${Number(day[2])}(?!\\d)|(?<!\\d)${Number(day[1])}月${Number(day[2])}日|(?<![\\d/])${Number(day[1])}/${Number(day[2])}(?![\\d/]))`
  const m = monthOf(w)
  if (m) return `(?:-${String(m).padStart(2, '0')}-\\d\\d(?!\\d)|(?<![a-z])${MONTHS[m - 1]}(?![a-z])|(?<!\\d)${m}月|(?<!十)${HAN_MONTHS[m - 1]}月)`
  if (!/^[a-z0-9]/.test(w)) return safe(w)
  if (/^[a-z]{1,3}\*$/.test(w)) return `(?<![a-z0-9])${w.slice(0, -1)}`
  // gpt4 is GPT-4
  const parts = w.split(/[-\u2010-\u2014]|(?<=^[a-z]+)(?=\d)/).filter(Boolean)
  if (parts.length === 1 && /^[a-z]{1,3}$/.test(parts[0])) return `(?<![a-z0-9])${parts[0].split('').join('\\.?')}${/^..[sxz]$/.test(parts[0]) ? '(?:e?s)?' : 's?'}(?![a-z0-9])`
  return `(?<![a-z0-9]|\\d[.,](?=\\d))${parts.map((p, i) => (/^\d/.test(p) ? number(p) : i < parts.length - 1 ? `${spelled(stem(p))}s?` : spelled(stem(p)))).join('[-\\s\u2010-\u2014]?')}`
}
export function matcher(words: string[]): (folded: string) => boolean {
  const all = words.map(w => new RegExp(pattern(w)))
  return s => all.every(r => r.test(s))
}

/** The sentence that holds the match, cut around it when it is long. */
export function excerpt(text: string, words: string[], lang: Lang): string | null {
  const lines = sentences(text), all = matcher(words), one = words.map(w => new RegExp(pattern(w)))
  const line = lines.find(l => all(fold(l))) ?? lines.find(l => one.some(r => r.test(fold(l))))
  if (!line) return null
  const max = lang === 'zh' && /[\u4e00-\u9fff]/.test(line) ? 64 : 150
  if (line.length <= max) return line
  const at = Math.max(0, line.search(new RegExp(words.map(w => pattern(w)).join('|'), 'i')))
  let from = Math.max(0, Math.min(at - Math.floor(max / 3), line.length - max)), to = Math.min(line.length, from + max)
  // To the nearest space, unless this is Chinese and there is none near.
  const after = line.indexOf(' ', from), before = line.lastIndexOf(' ', to)
  if (from && after >= 0 && after < from + 20) from = after + 1
  if (to < line.length && before > to - 20) to = Math.max(before, at + 1)
  return `${from ? '…' : ''}${line.slice(from, to)}${to < line.length ? '…' : ''}`
}

/** Cut into plain and matching pieces. Odd positions are the matches. */
export function pieces(text: string, words: string[]): string[] {
  return words.length ? text.split(new RegExp(`(${words.map(w => pattern(w, '[a-z]*')).join('|')})`, 'gi')) : [text]
}

/** GPT-4-level stays in one piece: a hyphen beside a figure is no place to end a line. */
export const unbroken = (s: string) => s.replace(/\d-(?=\S)|(?<=\S)-(?=\d)/g, '$&\u2060')
/** The same hyphens with a letter on each side, for the text of an issue, which people copy: there a span holds them and nothing is added. */
export const HELD = /([^\s<>&;-](?:(?<=\d)-[^\s<>&;-]|-\d[\d.]*)+)/g

const folded = new WeakMap<Index, { title: string; heads: string; text: string }[]>()
function hay(index: Index) {
  let h = folded.get(index)
  if (!h) folded.set(index, h = index.issues.map(i => ({ title: fold(i.title), heads: fold(`${i.title} ${i.heads} ${i.figure ?? ''} ${i.date}`), text: fold(i.text) })))
  return h
}

/** Every issue that holds all the words, the ones with them in the headline first. */
export function search(index: Index, q: string, lang: Lang, date: (iso: string) => string) {
  const h = hay(index), words = choose(q, hit => index.issues.some((i, n) => hit(`${h[n].heads} ${fold(date(i.date))} ${h[n].text}`)) || index.words.some(w => hit(fold(`${w.term} ${w.meaning}`)))), all = matcher(words)
  const issues = index.issues.map((i, n) => { const heads = `${h[n].heads} ${fold(date(i.date))}`; return { i, rank: all(h[n].title) ? 0 : all(heads) ? 1 : all(`${heads} ${h[n].text}`) ? 2 : 3 } })
    .filter(x => x.rank < 3).sort((a, b) => a.rank - b.rank).map(x => ({ ...x.i, line: x.rank ? excerpt(x.i.text, words, lang) : null }))
  const terms = index.words.filter(w => all(fold(`${w.term} ${w.meaning}`))).sort((a, b) => Number(all(fold(b.term))) - Number(all(fold(a.term))))
  return { words, issues, terms }
}

/** Three explained terms that turn up in the most issues, for a search that found nothing. */
export function instead(index: Index): string[] {
  const texts = hay(index).map(h => `${h.heads} ${h.text}`)
  return index.words.filter(w => w.term.length > (/[\u4e00-\u9fff]/.test(w.term) ? 1 : 5)).map(w => ({ t: w.term, n: texts.filter(matcher(asked(w.term))).length })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 3).map(x => x.t)
}

const loaded: Partial<Record<Lang, Promise<Index>>> = {}
export const loadIndex = (lang: Lang) => (loaded[lang] ??= fetch(lang === 'zh' ? '/zh/search.json' : '/search.json').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Index> }).catch(err => { delete loaded[lang]; throw err }))
