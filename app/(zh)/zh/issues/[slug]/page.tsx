import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getArticle } from '@/lib/articles'
import { dailyIssue, dailyIssues } from '@/lib/archive'
import { photoMap } from '@/lib/photos'
import { Daily, type Neighbour } from '@/components/site/IssuePage'
import { describe } from '@/lib/describe'
import { shareImage } from '@/lib/seo'
import { pair } from '@/components/site/Page'

export const revalidate = 300
export function generateStaticParams() { return [] }

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { slug } = await props.params
  const issue = await dailyIssue(slug)
  if (!issue?.hasZh) return {}
  const description = describe(issue, 'zh')
  return { title: issue.subjectZh!, description, alternates: pair('zh', `/issues/${slug}`, `/zh/issues/${slug}`), openGraph: { title: issue.subjectZh!, description, type: 'article', url: `/zh/issues/${slug}`, publishedTime: issue.sentAt.toISOString(), siteName: 'Daily Brief', locale: 'zh_CN', images: [shareImage('zh', slug, issue.subjectZh!)] } }
}

export default async function IssuePage(props: Props) {
  const { slug } = await props.params
  if (getArticle(slug)) redirect(`/issues/${slug}`) // the long reads exist in English only
  const [issue, every] = await Promise.all([dailyIssue(slug), dailyIssues()])
  if (!issue?.hasZh) redirect('/zh/lost') // a 404 with something on it, see lib/public-paths.ts
  const all = every.filter(x => x.hasZh), i = all.findIndex(x => x.slug === slug)
  const near = (x?: (typeof all)[number]): Neighbour | null => (x ? { href: `/zh/issues/${x.slug}`, title: x.subjectZh!, date: x.date } : null)
  return <Daily lang="zh" issue={issue} pictured={photoMap(every).get(slug)!} older={near(all[i + 1])} newer={i > 0 ? near(all[i - 1]) : null} sentAt={issue.sentAt} bodyHtml={null} />
}
