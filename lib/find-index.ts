import { ARTICLES } from '@/lib/articles'
import { dailyIssues } from '@/lib/archive'
import { isoDate, type Lang } from '@/lib/copy'
import type { Index } from '@/lib/find'
import { issueNumber, parseIssue, plain, wordsIn } from '@/lib/frontpage'

/** The full text of everything published, for one language. The long reads exist only in English, so both lists hold them. */
export async function buildIndex(lang: Lang): Promise<Index> {
  const all = await dailyIssues(), zh = lang === 'zh'
  const daily = zh ? all.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! })) : all
  const at = zh ? '/zh/issues/' : '/issues/', seen = new Set<string>()
  return {
    issues: [
      ...daily.map(i => { const { intro, sections } = parseIssue(i.body); return { title: i.subject, href: at + i.slug, date: i.date, figure: issueNumber(i)?.figure ?? null, heads: sections.map(s => s.heading).join(' '), text: [...intro, ...sections.flatMap(s => s.paragraphs)].map(plain).join(zh ? '' : ' ') } }),
      ...ARTICLES.map(a => ({ title: a.title, href: `/issues/${a.slug}`, date: isoDate(a.date), figure: null, heads: `${a.tag} ${a.sections.map(s => s.heading ?? '').join(' ')}`, text: [a.summary, a.intro, ...a.sections.map(s => plain(s.body.replace(/\s+/g, ' ')))].join(' ') })),
    ].sort((a, b) => b.date.localeCompare(a.date)),
    words: daily.flatMap(i => wordsIn(i).map(w => ({ term: w.term, meaning: w.meaning, href: at + i.slug }))).filter(w => { const k = w.term.toLowerCase(); return !seen.has(k) && !!seen.add(k) }),
  }
}
