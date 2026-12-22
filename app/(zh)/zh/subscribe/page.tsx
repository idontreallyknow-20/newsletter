import type { Metadata } from 'next'

import { pageMetadata } from '@/components/site/Page'
import { SubscribePage } from '@/components/site/pages'

export const metadata: Metadata = pageMetadata('zh', '/subscribe', '订阅', '每天早上用大白话讲一条经济或AI新闻，多伦多时间早上7点到8点之间发出。免费，中英双语。')

/** The form posts here without a script and comes back with ?state=. */
export default async function Page(props: { searchParams: Promise<{ state?: string; lang?: string }> }) {
  const { state } = await props.searchParams

  return <SubscribePage lang="zh" state={state === 'done' || state === 'confirm' || state === 'bad' || state === 'fail' ? state : undefined} />
}
