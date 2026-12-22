import { card } from '@/app/share/card'
import { getArticle } from '@/lib/articles'
import { dailyIssue, dailyIssues } from '@/lib/archive'
import { COPY, dateText } from '@/lib/copy'
import { coverMap } from '@/lib/cover-map'

export const revalidate = 3600
export const dynamic = 'force-static'
export const generateStaticParams = () => []

/** The picture of a page when it is shared: /share/daily-brief.png, /share/<slug>.png, and the same under /share/zh/. The addresses never change. */
export async function GET(_: Request, { params }: { params: Promise<{ name: string[] }> }) {
  const { name } = await params, zh = name[0] === 'zh' && name.length === 2
  const slug = /^([a-z0-9-]{1,200})\.png$/.exec(name.at(-1)!)?.[1]
  if (!slug || (name.length > 1 && !zh)) return new Response('Not found', { status: 404 })
  if (slug === 'daily-brief') return card(zh ? { title: '每天早上7点，\n把经济和AI讲清楚', foot: 'dailybriefhq.com', zh } : { title: 'The economy and AI, explained at 7 AM', foot: 'dailybriefhq.com' })
  const a = zh ? undefined : getArticle(slug)
  if (a) return card({ title: a.title, foot: `${COPY.en.issue.long}, ${a.date}`, cover: coverMap([]).get(slug) })
  const issue = await dailyIssue(slug), title = zh ? issue?.subjectZh : issue?.subject
  if (!issue || !title) return new Response('Not found', { status: 404 })
  return card({ title, foot: dateText(issue.date, zh ? 'zh' : 'en'), zh, cover: coverMap(await dailyIssues()).get(slug) })
}
