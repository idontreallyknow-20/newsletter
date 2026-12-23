// What an issue is about, read from its own headline and first lines by a fixed
// rule. The label over a headline and the photograph beside it both come from
// here, so the same issue always gets the same ones.
import type { Lang } from '@/lib/copy'

/** In this order a tie goes to the first. */
const TOPICS = {
  rates: { en: 'Interest rates', zh: '利率', words: /\brates?\b|\bhik(?:e|es|ed|ing)\b|\bfed\b|federal reserve|bank of canada|macklem|policy rate/g },
  prices: { en: 'Inflation', zh: '通胀', words: /inflation|\bcpi\b|\bcore\b|\bprices\b|grocer(?:y|ies)|cost of living/g },
  debt: { en: 'Debt', zh: '债务', words: /\bdebts?\b|\bbonds?\b|borrow\w*|deficits?|\bloans?\b|\bcash\b/g },
  jobs: { en: 'Jobs', zh: '就业', words: /\bjobs?\b|hiring|unemploy\w*|payrolls?|layoffs?|entry.level|\bwages?\b/g },
  work: { en: 'Productivity', zh: '生产率', words: /productivity|per hour|\bworkers?\b|\boutput\b/g },
  housing: { en: 'Housing', zh: '住房', words: /\bhousing\b|\bhomes?\b|\bhouses?\b|condos?|\bmortgages?\b|homebuild\w*|\brents?\b|\bgta\b/g },
  trade: { en: 'Trade', zh: '贸易', words: /tariffs?|\btrade\b|cusma|usmca|exports? to|imports?\b|shipping|\bports?\b|\bborder\b/g },
  energy: { en: 'Energy', zh: '能源', words: /gasoline|\boil\b|\bfuel\b|pipelines?|electricity|\bpower grid\b/g },
  chips: { en: 'Chips', zh: '芯片', words: /\bchips?\b|nvidia|semiconductors?|tsmc|huawei|export controls?|\bgpus?\b/g },
  ai: { en: 'AI', zh: 'AI', words: /\bai\b|openai|anthropic|data cent\w*|open weights|\bmodels?\b|inference/g },
  markets: { en: 'Markets', zh: '市场', words: /\bstocks?\b|\bmarkets?\b|\bshares\b|sell.?off|\bindex\b|investors?/g },
} satisfies Record<string, { en: string; zh: string; words: RegExp }>
export type Topic = keyof typeof TOPICS
const NAMES = Object.keys(TOPICS) as Topic[]

/** The subject of an issue, or null when its words name none. A word in the headline counts four times one that only the first lines have. */
export function topicOf(title: string, lead = ''): Topic | null {
  const found = (text: string, t: Topic) => new Set(text.toLowerCase().match(TOPICS[t].words) ?? []).size
  let best: Topic | null = null, most = 0
  for (const t of NAMES) { const n = found(title, t) * 4 + Math.min(3, found(lead, t)); if (n > most) { best = t; most = n } }
  return best
}

export const topicName = (topic: Topic | null, lang: Lang) => (topic ? TOPICS[topic][lang] : lang === 'zh' ? '经济' : 'Economy')
