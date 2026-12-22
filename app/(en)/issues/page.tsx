import type { Metadata } from 'next'
import { pageMetadata } from '@/components/site/Page'
import { ArchivePage } from '@/components/site/pages'

export const revalidate = 300
export const metadata: Metadata = pageMetadata('en', '/issues', 'Archive: every issue', 'Every issue Daily Brief has sent, and its explainers, with search.')

export default function Page() { return <ArchivePage lang="en" /> }
