import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { ARTICLES, getArticle } from '@/lib/articles'
import { dailyIssue, dailyIssues } from '@/lib/archive'
import { isoDate } from '@/lib/copy'
import { photoMap } from '@/lib/photos'
import { Daily, Long, type Neighbour } from '@/components/site/IssuePage'
import { describe } from '@/lib/describe'
import { shareImage } from '@/lib/seo'
import { pair } from '@/components/site/Page'

export const revalidate = 300
export function generateStaticParams() { return ARTICLES.map(a => ({ slug: a.slug })) }

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { slug } = await props.params
  const a = getArticle(slug)
  if (a) return { title: a.title, description: a.summary, alternates: pair('en', `/issues/${slug}`, null), openGraph: { title: a.title, description: a.summary, type: 'article', url: `/issues/${slug}`, publishedTime: isoDate(a.date), section: a.tag, siteName: 'Daily Brief', locale: 'en_CA', images: [shareImage('en', slug, a.title)] } }
  const issue = await dailyIssue(slug)
  if (!issue) return {}
  const description = describe(issue, 'en')
  return { title: issue.subject, description, alternates: pair('en', `/issues/${slug}`, issue.hasZh ? `/zh/issues/${slug}` : null), openGraph: { title: issue.subject, description, type: 'article', url: `/issues/${slug}`, publishedTime: issue.sentAt.toISOString(), siteName: 'Daily Brief', locale: 'en_CA', images: [shareImage('en', slug, issue.subject)] } }
}

export default async function IssuePage(props: Props) {
  const { slug } = await props.params
  const a = getArticle(slug)
  if (a) {
    const i = ARTICLES.indexOf(a)
    const near = (x?: (typeof ARTICLES)[number]): Neighbour | null => (x ? { href: `/issues/${x.slug}`, title: x.title, date: isoDate(x.date) } : null)
    return <Long article={a} pictured={photoMap([]).get(slug)!} older={near(ARTICLES[i + 1])} newer={near(ARTICLES[i - 1])} />
  }
  const [issue, all] = await Promise.all([dailyIssue(slug), dailyIssues()])
  if (!issue) redirect('/lost') // a 404 with something on it, see lib/public-paths.ts
  const i = all.findIndex(x => x.slug === slug)
  const near = (x?: (typeof all)[number]): Neighbour | null => (x ? { href: `/issues/${x.slug}`, title: x.subject, date: x.date } : null)
  return <Daily lang="en" issue={issue} pictured={photoMap(all).get(slug)!} older={near(all[i + 1])} newer={i > 0 ? near(all[i - 1]) : null} sentAt={issue.sentAt} bodyHtml={issue.bodyHtml} />
}
