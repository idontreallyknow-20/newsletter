import type { Metadata } from 'next'
import { pair } from '@/components/site/Page'
import { ArchivePage } from '@/components/site/pages'

export const revalidate = 300
export const metadata: Metadata = { title: 'The archive', description: 'Every issue Daily Brief has sent, daily and long, with search.', alternates: pair('en', '/issues', '/zh/issues') }

export default function Page() { return <ArchivePage lang="en" /> }
