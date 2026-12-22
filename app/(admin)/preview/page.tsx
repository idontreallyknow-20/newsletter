import type { Metadata } from 'next'
import Previews from '@/components/admin/Previews'

export const metadata: Metadata = { title: 'Preview' }

export default async function Page({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams
  return <Previews date={date} />
}
