import type { DailyIssue } from '@/lib/archive'

// The front page is cut from issues that really went out. Nothing here writes a
// word: every string returned is a piece of an issue, exactly as printed.

export interface Section { heading: string; paragraphs: string[] }
export interface Cut { text: string; slug: string; date: string }
export interface NumberCut extends Cut { figure: string }
export interface WordCut extends Cut { term: string; meaning: string }
export interface FrontPage {
  lead: DailyIssue & { intro: string; sections: Section[] }
  takeaway: string[]
  words: WordCut[]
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

/** Chinese counts in ten thousands: 24,000 is printed as 2.4万, in the figure and in the line it comes from. */
function counted(n: NumberCut): NumberCut {
  const v = Number(n.figure.replace(/,/g, ''))
  if (!/[\u4e00-\u9fff]/.test(n.text) || !/^\d{1,3}(?:,\d{3})+$/.test(n.figure) || v < 10000 || v % 100) return n
  const figure = v >= 1e8 ? `${v / 1e8}亿` : `${v / 1e4}万`
  return figure.length > 8 ? n : { ...n, figure, text: n.text.replace(n.figure, figure) }
}

/** The figure to print big for an issue, with the sentence it comes from: one that stands alone, or else the first that names one. */
export function issueNumber(issue: DailyIssue): NumberCut | null {
  const own = numbersIn(issue)[0]
  if (own) return counted(own)
  const { intro, sections } = parseIssue(issue.body)
  for (const text of [...intro, ...sections.flatMap(s => s.paragraphs)].flatMap(p => sentences(plain(p)))) {
    const figure = mainFigure(text)
    if (figure) return counted({ figure, text, slug: issue.slug, date: issue.date })
  }
  return null
}

/** The web pages an issue links to, each once, in the order it names them. */
export function sourcesIn(body: string): { label: string; href: string; host: string }[] {
  const out: { label: string; href: string; host: string }[] = []
  for (const [, label, href] of body.matchAll(/(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    if (!URL.canParse(href) || out.some(x => x.href === href)) continue
    out.push({ label: plain(label), href, host: new URL(href).hostname.replace(/^www\./, '') })
  }
  return out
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
      if (figure && s.length >= min && s.length <= max && !/^(?:这|那|它|他|她|其中|但|而|所以|如果)/.test(s) && !/今天|今早|明天|昨天|预计|预测|预期|将会|会在/.test(s) && !/\b(?:this morning|today|tomorrow|yesterday|expects?|expected|forecasts?|will)\b/i.test(s) && !/^(?:That|This|These|Those|It|He|She|They|Its|His|Her|And|But|So|Here|Both|If|Revisions)\b/.test(s)) out.push({ figure, text: s, slug: issue.slug, date: issue.date })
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
  const [today] = issues
  if (!today) return null
  const { intro, sections } = parseIssue(today.body)
  const last = sections.at(-1)
  const isTakeaway = Boolean(last && sections.length > 1 && /takeaway|watch|what to do|^(?:要点|总结|我的建议|接下来)/i.test(last.heading))
  return {
    lead: { ...today, intro: plain(intro.join(' ')), sections: sections.slice(0, isTakeaway ? -1 : undefined).map(s => ({ heading: s.heading, paragraphs: s.paragraphs.map(plain) })) },
    takeaway: isTakeaway ? sentences(plain(last!.paragraphs.join(' '))) : [],
    words: dedupe(issues.slice(0, 14).flatMap(wordsIn)).slice(0, 5),
  }
}

const dedupe = (w: WordCut[]) => w.filter((x, i) => w.findIndex(y => y.term.toLowerCase() === x.term.toLowerCase()) === i)
