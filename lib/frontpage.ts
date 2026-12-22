import type { DailyIssue } from '@/lib/archive'

// The front page is cut from issues that really went out. Nothing here writes a
// word: every string returned is a piece of an issue, exactly as printed.

export interface Section { heading: string; paragraphs: string[] }
export interface Cut { text: string; slug: string; date: string }
export interface NumberCut extends Cut { figure: string }
export interface QuoteCut extends Cut { quote: string; source: string }
export interface WordCut extends Cut { term: string; meaning: string }
export interface FrontPage {
  lead: DailyIssue & { intro: string; sections: Section[]; headings: string[] }
  takeaway: string[]
  numbers: NumberCut[]
  quote: QuoteCut | null
  words: WordCut[]
  briefs: (Cut & { subject: string })[]
}

export const plain = (md: string) => md.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/(^|\s)[*_]([^*_]+)[*_]/g, '$1$2').trim()

export function parseIssue(body: string): { intro: string[]; sections: Section[] } {
  const intro: string[] = [], sections: Section[] = []
  for (const block of body.replace(/\r/g, '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean)) {
    const [first, ...rest] = block.split('\n')
    const h = /^#{1,4}\s+(.+)$/.exec(first)
    if (h) {
      sections.push({ heading: plain(h[1]), paragraphs: [] })
      if (rest.length) sections.at(-1)!.paragraphs.push(rest.join(' '))
    } else (sections.at(-1)?.paragraphs ?? intro).push(block.replace(/\n/g, ' '))
  }
  return { intro, sections }
}

const ABBR = /(?:\b(?:[A-Z]|Mr|Mrs|Ms|Dr|St|Jan|Feb|Mar|Apr|Aug|Sept?|Oct|Nov|Dec|No|vs|Inc|Corp|Ltd|Co|Gov|Sen|Rep|a\.m|p\.m|U\.S|U\.K|E\.U|i\.e|e\.g))\.$/

/** Split into sentences without breaking on "Jan. 27", "U.S." or "$1.15". */
export function sentences(text: string): string[] {
  const out: string[] = []
  let start = 0
  const end = /[.!?。！？]["”’」)]*(?=\s+|$)|[。！？]["”’」）]*/g
  for (let m; (m = end.exec(text));) {
    const upto = text.slice(start, m.index + m[0].length).trim()
    const next = text.slice(m.index + m[0].length).trimStart()
    if (m[0] === '.' && ABBR.test(upto) && next) {
      // "9 a.m. The hearing" ends a sentence; "9 a.m. Toronto time" does not. Only the first is safe to call.
      if (!/(?:a\.m|p\.m)\.$/.test(upto) || !/^(?:The|A|An|If|It|He|She|They|In|On|And|But|So|That|This)\s/.test(next)) continue
    }
    if (next && /^[a-z]/.test(next)) continue
    out.push(upto)
    start = m.index + m[0].length
  }
  const tail = text.slice(start).trim()
  if (tail) out.push(tail)
  return out
}

const FIGURE = /\d+(?:\.\d+)?%?(?: to |到)\d+(?:\.\d+)?%|\d[\d,]*(?:\.\d+)?[万亿]+(?:美元|加元|元)?|(?:US\$|C\$|CA\$|\$)\s?\d[\d,]*(?:\.\d+)?(?:\s(?:million|billion|trillion))?|\d[\d,]*(?:\.\d+)?%|\b\d{1,3}(?:,\d{3})+\b/g

/** The figure a sentence is about, or null when it has none or too many to say which. */
export function mainFigure(sentence: string): string | null {
  const all = sentence.match(FIGURE) ?? []
  if (!all.length || all.length > 3) return null
  return all[0] ?? null
}

/** The figure to print big for an issue: one from a line that stands alone, or else the first one it names. */
export function issueFigure(issue: DailyIssue): string | null {
  const { intro, sections } = parseIssue(issue.body)
  return numbersIn(issue)[0]?.figure ?? [...intro, ...sections.flatMap(s => s.paragraphs)].flatMap(p => sentences(plain(p))).map(mainFigure).find(Boolean) ?? null
}

function numbersIn(issue: DailyIssue): NumberCut[] {
  const { intro, sections } = parseIssue(issue.body)
  const out: NumberCut[] = []
  for (const p of [...intro, ...sections.flatMap(s => s.paragraphs)]) {
    for (const s of sentences(plain(p))) {
      const figure = mainFigure(s)
      // A line that leans on the one before it makes no sense on its own.
      // Neither does one about "this morning" a week later, or one that was still a forecast.
      const [min, max] = /[\u4e00-\u9fff]/.test(s) ? [18, 90] : [50, 190]
      if (figure && s.length >= min && s.length <= max && !/^(?:这|那|它|他|她|其中|但|而|所以|如果)/.test(s) && !/今天|今早|明天|昨天|预计|将会|会在/.test(s) && !/\b(?:this morning|today|tomorrow|yesterday|expects?|expected|will)\b/i.test(s) && !/^(?:That|This|These|Those|It|He|She|They|Its|His|Her|And|But|So|Here|Both|If|Revisions)\b/.test(s)) out.push({ figure, text: s, slug: issue.slug, date: issue.date })
    }
  }
  return out
}

function quotesIn(issue: DailyIssue): QuoteCut[] {
  const { sections } = parseIssue(issue.body)
  const out: QuoteCut[] = []
  for (const p of sections.flatMap(s => s.paragraphs)) {
    for (const s of sentences(plain(p))) {
      const m = /["“]([^"“”]{8,150})["”]/.exec(s)
      if (!m || (s.match(/["“”]/g) ?? []).length > 2) continue
      const quote = m[1].replace(/[,，。]$/, '')
      // Only when the same sentence names who said it. "He said" is no use on its own.
      const en = /(?:\b[A-Z][\w’'-]+ (?:said|told|called|quoted|wrote|warned)\b|\b(?:quoted|told)\b.*\b[A-Z][a-z]+ [A-Z][a-z]+)/.test(s) && !/^(?:He|She|They)\b/.test(s) && quote.split(' ').length >= 5
      const zh = /[\u4e00-\u9fff]/.test(quote) && quote.length >= 8 && /说|称|表示|告诉|警告/.test(s) && !/^[他她]/.test(s)
      if (en || zh) out.push({ quote, source: s, text: s, slug: issue.slug, date: issue.date })
    }
  }
  return out
}

/** "**inference**, which means running a model" and "**dot plot** (the chart where...)": a word and the meaning printed beside it. */
export function wordsIn(issue: Pick<DailyIssue, 'body' | 'slug' | 'date'>): WordCut[] {
  const out: WordCut[] = []
  for (const block of issue.body.split(/\n{2,}/)) {
    for (const m of block.matchAll(/\*\*([^*]{2,60})\*\*(.*)/g)) {
      const after = m[2]
      const paren = /^\s*\(([^)]{12,240})\)/.exec(after)
      const comma = /^,\s+((?:which|the|a|an|measures|bonds|money|debt|commitments|promises)\b[^.]*?)(?:(?<!\d),(?!\d)\s*(?=\b(?:fell|rose|was|is|are|has|have|roughly|grew|though|though some|slipped|and|but|went)\b)|\.(?=\s|$))/.exec(after)
      const chinese = /^（([^）]{2,20})）[，,]\s*(?:也就是|即|指的是|就是)([^。；]{4,60}?)[，。；]/.exec(after) ?? /^()[，,（]\s*(?:也就是|即|指的是|就是)([^。；）]{4,60}?)[，。；）]/.exec(after)
      const meaning = (chinese?.[2] ?? paren?.[1] ?? comma?.[1])?.replace(/^which (?:means? |is |are )?/, '').replace(/,\s+(?:so far|so that's|as of)\b.*$/, '').trim()
      if (meaning && meaning.length >= (chinese ? 4 : 12)) out.push({ term: m[1], meaning, text: `${m[1]}: ${meaning}`, slug: issue.slug, date: issue.date })
    }
  }
  return out
}

/** Built from newest first. Null when there is nothing to print. */
export function frontPage(issues: DailyIssue[]): FrontPage | null {
  const [today, ...past] = issues
  if (!today) return null
  const { intro, sections } = parseIssue(today.body)
  const last = sections.at(-1)
  const isTakeaway = Boolean(last && /takeaway|watch|what to do/i.test(last.heading))
  const numbers: NumberCut[] = []
  // The strongest line of each of the last few issues, so the page is a week and not one story.
  for (const i of issues.slice(0, 7)) {
    const pick = numbersIn(i).find(n => !numbers.some(x => x.figure === n.figure))
    if (pick) numbers.push(pick)
    if (numbers.length === 4) break
  }
  return {
    lead: { ...today, intro: plain(intro.join(' ')), sections: sections.slice(0, isTakeaway ? -1 : undefined).map(s => ({ heading: s.heading, paragraphs: s.paragraphs.map(plain) })), headings: sections.map(s => s.heading) },
    takeaway: isTakeaway ? sentences(plain(last!.paragraphs.join(' '))) : [],
    numbers,
    quote: issues.slice(0, 7).flatMap(quotesIn)[0] ?? null,
    words: dedupe(issues.slice(0, 14).flatMap(wordsIn)).slice(0, 5),
    briefs: past.slice(0, 6).map(i => ({ subject: i.subject, text: sentences(plain(parseIssue(i.body).intro.join(' ')))[0] ?? '', slug: i.slug, date: i.date })),
  }
}

const dedupe = (w: WordCut[]) => w.filter((x, i) => w.findIndex(y => y.term.toLowerCase() === x.term.toLowerCase()) === i)
