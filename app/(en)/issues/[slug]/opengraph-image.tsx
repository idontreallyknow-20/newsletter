import { card } from '@/app/share/card'
import { getArticle } from '@/lib/articles'
import { dailyIssue } from '@/lib/archive'
import { dateText, isoDate } from '@/lib/copy'

export { size, contentType } from '@/app/share/card'
export const alt = 'The headline of this issue over a street before sunrise'
export const revalidate = 86400

export default async function Image(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params
  const a = getArticle(slug)
  if (a) return card({ title: a.title, foot: `Long read, ${a.date}` })
  const issue = await dailyIssue(slug)
  return card(issue ? { title: issue.subject, foot: dateText(issue.date, 'en') } : { title: 'The economy and AI, explained by 7 AM', foot: 'dailybriefhq.com' })
}
