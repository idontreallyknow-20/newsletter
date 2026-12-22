import { card } from '@/app/share/card'
import { dailyIssue } from '@/lib/archive'
import { dateText } from '@/lib/copy'

export { size, contentType } from '@/app/share/card'
export const alt = '这一期的标题，背景是日出前的街道'
export const revalidate = 86400

export default async function Image(props: { params: Promise<{ slug: string }> }) {
  const issue = await dailyIssue((await props.params).slug)
  return card(issue?.subjectZh ? { title: issue.subjectZh, foot: dateText(issue.date, 'zh'), zh: true } : { title: '每天早上7点前，讲清楚经济和AI', foot: 'dailybriefhq.com', zh: true })
}
