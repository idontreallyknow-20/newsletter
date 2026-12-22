import type { Metadata } from 'next'

import { pair } from '@/components/site/Page'
import { SubscribePage } from '@/components/site/pages'

export const metadata: Metadata = { title: '订阅', description: '每天早上用大白话讲一条经济或AI新闻，多伦多时间早上7点发出。免费，中英双语。', alternates: pair('zh', '/subscribe', '/zh/subscribe') }

/** The form posts here without a script and comes back with ?state=. */
export default async function Page(props: { searchParams: Promise<{ state?: string; lang?: string }> }) {
  const { state } = await props.searchParams

  return <SubscribePage lang="zh" state={state === 'done' || state === 'confirm' || state === 'bad' || state === 'fail' ? state : undefined} />
}
