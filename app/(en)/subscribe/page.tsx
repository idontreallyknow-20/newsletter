import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { pageMetadata } from '@/components/site/Page'
import { SubscribePage } from '@/components/site/pages'

export const metadata: Metadata = pageMetadata('en', '/subscribe', 'Subscribe', 'One story in economics or AI each morning, in plain words, between 7:00 and 8:00 AM Toronto time. Free, in English or Chinese.')

/** The form posts here without a script and comes back with ?state=. */
export default async function Page(props: { searchParams: Promise<{ state?: string; lang?: string }> }) {
  const { state, lang } = await props.searchParams
  if (lang === 'zh') redirect('/zh/subscribe')
  return <SubscribePage lang="en" state={state === 'done' || state === 'confirm' || state === 'bad' || state === 'fail' ? state : undefined} />
}
