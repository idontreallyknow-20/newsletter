import type { Lang } from '@/lib/copy'
import { sentences } from '@/lib/frontpage'

/** What the search box looks through, one file per language. Nobody downloads it until they search. */
export interface Found { title: string; href: string; date: string; figure: string | null; heads: string; text: string }
export interface FoundWord { term: string; meaning: string; href: string }
export interface Index { issues: Found[]; words: FoundWord[] }

export const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’']/g, '')

/** The words someone typed, without plural endings, so "mortgages" also finds "mortgage". */
export const asked = (q: string) => fold(q).split(/[\s,，。、]+/).filter(Boolean).map(w => /^[a-z]{4,}s$/.test(w) && !/(?:ss|us|is)$/.test(w) ? w.replace(/ies$|s$/, '') : w)

const safe = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A Latin word has to start where a word starts, so "AI" does not find "said". Chinese has no such edge. */
const pattern = (w: string) => (/^[a-z0-9]/.test(w) ? `(?<![a-z0-9])${safe(w)}` : safe(w))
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
  const at = Math.max(0, line.search(new RegExp(words.map(pattern).join('|'), 'i')))
  let from = Math.max(0, Math.min(at - Math.floor(max / 3), line.length - max)), to = Math.min(line.length, from + max)
  if (from && /\s/.test(line)) from = line.indexOf(' ', from) + 1 || from
  if (to < line.length && /\s/.test(line)) to = Math.max(line.lastIndexOf(' ', to), at + 1)
  return `${from ? '…' : ''}${line.slice(from, to)}${to < line.length ? '…' : ''}`
}

/** Cut into plain and matching pieces. Odd positions are the matches. */
export function pieces(text: string, words: string[]): string[] {
  return words.length ? text.split(new RegExp(`(${words.map(w => pattern(w) + (/^[a-z]/.test(w) ? '[a-z]*' : '')).join('|')})`, 'gi')) : [text]
}

const folded = new WeakMap<Index, { title: string; heads: string; text: string }[]>()
function hay(index: Index) {
  let h = folded.get(index)
  if (!h) folded.set(index, h = index.issues.map(i => ({ title: fold(i.title), heads: fold(`${i.title} ${i.heads} ${i.figure ?? ''} ${i.date}`), text: fold(i.text) })))
  return h
}

/** Every issue that holds all the words, the ones with them in the headline first. */
export function search(index: Index, q: string, lang: Lang, date: (iso: string) => string) {
  const words = asked(q), all = matcher(words)
  const h = hay(index)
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
