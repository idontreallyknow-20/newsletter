import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { pair } from '@/components/site/Page'
import { SubscribePage } from '@/components/site/pages'

export const metadata: Metadata = { title: 'Subscribe', description: 'One story in economics or AI each morning, in plain words, around 7 AM Toronto time. Free, in English or Chinese.', alternates: pair('en', '/subscribe', '/zh/subscribe') }

/** The form posts here without a script and comes back with ?state=. */
export default async function Page(props: { searchParams: Promise<{ state?: string; lang?: string }> }) {
  const { state, lang } = await props.searchParams
  if (lang === 'zh') redirect('/zh/subscribe')
  return <SubscribePage lang="en" state={state === 'done' || state === 'confirm' || state === 'bad' || state === 'fail' ? state : undefined} />
}
