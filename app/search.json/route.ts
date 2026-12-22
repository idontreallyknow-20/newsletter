import { ARTICLES } from '@/lib/articles'
import { dailyIssues } from '@/lib/archive'
import { isoDate } from '@/lib/copy'
import { issueNumber, parseIssue, wordsIn } from '@/lib/frontpage'

export const revalidate = 300

/** Everything the search box looks through, in both languages. It is fetched the first time the box opens. */
export interface Found { title: string; href: string; date: string; figure: string | null; more: string }
export interface FoundWord { term: string; meaning: string; href: string }
export interface Index { issues: Found[]; words: FoundWord[] }

export async function GET() {
  const all = await dailyIssues()
  const build = (zh: boolean): Index => {
    const daily = zh ? all.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! })) : all
    const at = zh ? '/zh/issues/' : '/issues/', seen = new Set<string>()
    return {
      issues: [
        ...daily.map(i => ({ title: i.subject, href: at + i.slug, date: i.date, figure: issueNumber(i)?.figure ?? null, more: parseIssue(i.body).sections.map(s => s.heading).join(' ') })),
        ...ARTICLES.map(a => ({ title: a.title, href: `/issues/${a.slug}`, date: isoDate(a.date), figure: null, more: `${a.tag} ${a.summary}` })),
      ].sort((a, b) => b.date.localeCompare(a.date)),
      words: daily.flatMap(i => wordsIn(i).map(w => ({ term: w.term, meaning: w.meaning, href: at + i.slug }))).filter(w => { const k = w.term.toLowerCase(); return !seen.has(k) && !!seen.add(k) }),
    }
  }
  return Response.json({ en: build(false), zh: build(true) })
}
