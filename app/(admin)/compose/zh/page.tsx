import type { Metadata } from 'next'
import Write from '@/components/admin/Write'

export const metadata: Metadata = { title: 'Write in Chinese' }

export default async function Page({ searchParams }: { searchParams: Promise<{ draft?: string; date?: string }> }) {
  const { draft, date } = await searchParams
  const id = /^\d{1,9}$/.test(draft ?? '') ? Number(draft) : undefined
  return <Write key={`${id}-${date}`} language="zh" draft={id} date={/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ? date : undefined} />
}
