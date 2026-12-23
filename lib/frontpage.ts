import type { DailyIssue } from '@/lib/archive'
import { saidOf } from '@/lib/figures'
import { cut } from '@/lib/settings'

// The front page is cut from issues that really went out. Nothing here writes a
// word: every string returned is a piece of an issue, exactly as printed.

export interface Section { heading: string; paragraphs: string[] }
export interface Cut { text: string; slug: string; date: string }
/** `label` is the few words around the figure in its own sentence, with the figure lifted out. */
export interface NumberCut extends Cut { figure: string; label: string | null }
export interface WordCut extends Cut { term: string; meaning: string }
export interface FrontPage {
  lead: DailyIssue & { intro: string; sections: Section[] }
  takeaway: string[]
  words: WordCut[]
}

export const plain = (md: string) => md.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/(^|\s)[*_]([^*_]+)[*_]/g, '$1$2').trim()

/** The start of an issue in plain words, for the line an inbox shows beside the subject. */
export const opening = (md: string) => cut(plain(md.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#')) ?? '').replace(/[*_`]/g, ''), 140)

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

const FIGURE = /\d+(?:\.\d+)?%?(?: to |(?:上调|下调|升|降|加|减)?到)\d+(?:\.\d+)?%|\d[\d,]*(?:\.\d+)?\s?[万亿]+(?:美元|加元|元)?|\d{4,}(?=[人个]|\s?(?:美元|加元))|(?:US\$|C\$|CA\$|\$)\s?\d[\d,]*(?:\.\d+)?(?:\s(?:million|billion|trillion))?|\d[\d,]*(?:\.\d+)?%|\b\d{1,3}(?:,\d{3})+\b/g

/** The figure a sentence is about, or null when it has none or too many to say which. */
export function mainFigure(sentence: string): string | null {
  const all = sentence.match(FIGURE) ?? []
  if (!all.length || all.length > 3) return null
  return all[0] ?? null
}

const HAN = /[\u4e00-\u9fff]/

/** 24,000 beside 7.8万 looks like two kinds of number, so Chinese pages print both the Chinese way. */
const said = (figure: string) => figure.replace(/(\d)\s(?=[万亿])/, '$1').replace(/^(\d{1,4}),(\d)00\d?$/, (_, a, b) => `${a}${b === '0' ? '' : `.${b}`}万`.replace(/^(\d+)(?:\.(\d))?万$/, (__, n, d) => `${(Number(n) + Number(d ?? 0) / 10) / 10}万`)).replace(/%(?:上调|下调|升|降|加|减)到/, '%到')

const LOOSE = /(?:^|\s)(?:by|to|at|of|on|in|for|from|above|below|over|under|about|roughly|almost|nearly|just|only|another|more than|less than|fewer than|around|a|an|the|with|is|are|was|were|and|some|as much as|still)$/i
/** "its policy rate" says nothing without the line before it. */
const owned = (label: string) => (/^(?:its|their|his|her)\s/i.test(label) ? null : label)
/** The words that say what a figure counts, three to six of them where the sentence allows it, in the order they were printed. */
export function figureLabel(sentence: string, figure: string): string | null {
  const at = sentence.indexOf(figure)
  if (at < 0) return null
  if (HAN.test(sentence)) {
    let before = sentence.slice(0, at).split(/[，。；：（）“”]/).at(-1)!.trim(), after = sentence.slice(at + figure.length).split(/[，。；：（）“”、]/)[0].replace(/^\s?多?(?:个|张|名|家|人(?!数))/, '').trim()
    before = before.replace(/^.*(?:把|其中)/, '').replace(/^.*了(?=.{4})/, '').replace(/(?:将近|大约|大概|超过|高达|接近|约|近|了|从|到|在|为|是|至|一共|一下子)+$/, '').trim()
    const rest = after
    if (/^(?:是|，|以|左右|和|至|到)/.test(after) || after.length > 8) after = ''
    const whole = before + after
    return whole.length > 1 && whole.length <= 18 ? whole : before.length > 1 && before.length <= 18 ? before : rest.length > 1 && rest.length <= 12 ? rest : null
  }
  const strip = (t: string) => { let v = t.trim(); while (LOOSE.test(v) || LOOSE.test(` ${v}`)) v = v.replace(LOOSE, '').trim(); return v }
  const before = strip(sentence.slice(0, at).split(/[,;:()“”"]|\s(?:that|which|while|because|when|where|with|and (?=the|its|their|it)|but|(?:said|says|reported|wrote|noted|found|announced)(?: on \w+)?)\s/i).at(-1)!.replace(/^\s*that\s/, ''))
  const after = sentence.slice(at + figure.length).split(/[,;:()“”"]|\.(?:\s|$)|\s(?:that|which|while|because|when|where|but|as|(?<!between \w+ )and)\s/i)[0].trim()
  const n = (t: string) => t.split(/\s+/).filter(Boolean).length, whole = `${before} ${after}`.trim()
  // "The US lost 6,000 jobs in November" is read under its figure as "jobs the US lost in November".
  const done = /^(\w.*\s(?:lost|added|shed|cut|created|built|sold|gained|bought|hired|gave out))$/.exec(before), thing = /^([a-z]+)(?:\s(.*))?$/.exec(after)
  if (done && thing && n(whole) <= 8 && !LOOSE.test(` ${thing[1]}`)) return `${thing[1]} ${done[1].replace(/^(?:The|A|Its)\b/, w => w.toLowerCase())} ${thing[2] ?? ''}`.trim()
  if (n(whole) <= 6) return n(whole) > 1 ? whole : null
  if (n(after) >= 3 && n(after) <= 6 && !/^(?:on|in|from|to|at|over|between|by|for|of|since|after|or|than|per)\b/i.test(after)) return after
  if (n(before) >= 2 && n(before) <= 6) return owned(before)
  // Too long: keep the end of it, from the word that opens the last noun.
  const tail = /\b(?:the|its|their|a|an|this|his|her)\s(?:[\w'’-]+\s?){1,5}$/i.exec(before)?.[0].trim()
  return tail && n(tail) >= 2 ? owned(tail) : null
}

const DOWN = /\b(?:fell|falls?|falling|drop\w*|los[et]\w*|losses|down|slid|slipped|shrank|lower|cools?)\b|跌|降|减少|回落|流失/, UP = /\b(?:rose|rises?|up|jump\w*|add(?:ed|s)|gain\w*|grew|grows|hike\w*|rais\w+|climb\w*)\b|涨|增|升|加息|回暖/
/** 1 when a line moves the way the headline does, -1 when it moves the other way. */
const agrees = (title: string, line: string) => { const w = (t: string) => Number(UP.test(t)) - Number(DOWN.test(t)); return w(title) * w(line) }

/**
 * The figure to print big for an issue, with the sentence it comes from. The
 * figure the headline names comes first, then one from a sentence about what
 * the headline is about, then one that stands alone. An issue whose only figure is about something
 * else prints none.
 */
export function issueNumber(issue: DailyIssue): NumberCut | null {
  const { intro, sections } = parseIssue(issue.body)
  const zh = HAN.test(issue.body), title = (zh ? issue.subjectZh ?? issue.subject : issue.subject) ?? ''
  const about = zh
    ? [...new Set((title.match(/[\u4e00-\u9fff]{2,}|[A-Za-z]{2,}/g) ?? []).filter(w => !/^(?:新计划|自己)$/.test(w)).flatMap(w => (HAN.test(w) ? Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2)) : [w])))]
    : [...new Set((title.toLowerCase().match(/\bai\b|[a-z]{3,}/g) ?? []).filter(w => !/^(?:the|and|its|for|are|was|will|with|after|what|you|set|this|from|than|them|they|who|how|not|but|out|one|should|today|new|day|week|month|year|plan)$/.test(w)).map(w => (/^los/.test(w) ? 'los' : w.slice(0, 4))))]
  const lines = [...intro, ...sections.flatMap(s => s.paragraphs)].flatMap(p => sentences(plain(p))), hand = saidOf(issue.slug, zh)
  // A caption written by hand stands only while the issue still prints its figure.
  const from = hand && lines.find(l => said(l).includes(hand[0]) || l.includes(hand[0]) || (mainFigure(l) !== null && said(mainFigure(l)!) === hand[0]))
  if (hand && from) return { figure: hand[0], label: hand[1], text: from, slug: issue.slug, date: issue.date }
  let best: NumberCut | null = null, top = -Infinity, k = 0
  for (const text of lines) {
    const figure = mainFigure(text)
    if (!figure) continue
    const words = text.toLowerCase().match(/[a-z]+/g) ?? [], hits = about.filter(a => (zh ? text.includes(a) : words.some(w => (a === 'ai' ? w === a : w.startsWith(a))))).length
    const clause = text.split(/[,，；;](?!\d{3})/).find(c => c.includes(figure)) ?? text, way = agrees(title, clause)
    if (!hits && way <= 0 && !title.includes(figure) && title.length > 12) continue
    const forecast = /今天|今早|明天|预计|预测|预期|将会|会(?!议)/.test(clause) || /\b(?:this morning|today|expects?|forecasts?|will|if you|your|you)\b/i.test(clause) || /^(?:If|如果)/.test(text)
    const label = figureLabel(text, figure)
    const score = (title.includes(figure) ? 9 : 0) + Math.min(hits, 3) * 2 + (alone(text) ? 3 : 0) + (label ? 1 : 0) + way * 2 - (forecast ? 4 : 0) - k++ * 0.6
    if (score > top) { top = score; best = { figure: zh ? said(figure) : figure, label, text: zh && /^[\d,]+$/.test(figure) ? text.replace(figure, said(figure)) : text, slug: issue.slug, date: issue.date } }
  }
  return best
}

/** A line that leans on the one before it makes no sense on its own. Neither does one about "this morning" a week later, or one that was still a forecast. */
function alone(s: string): boolean {
  const [min, max] = HAN.test(s) ? [18, 90] : [50, 190]
  return s.length >= min && s.length <= max && !/^(?:这|那|它|他|她|其中|但|而|所以|如果)/.test(s) && !/今天|今早|明天|昨天|预计|预测|预期|将会|会在/.test(s) && !/\b(?:this morning|today|tomorrow|yesterday|expects?|expected|forecasts?|will)\b/i.test(s) && !/^(?:That|This|These|Those|It|He|She|They|Its|His|Her|And|But|So|Here|Both|If|Revisions)\b/.test(s)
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
