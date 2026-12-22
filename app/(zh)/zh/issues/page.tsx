import type { Metadata } from 'next'
import { pageMetadata } from '@/components/site/Page'
import { ArchivePage } from '@/components/site/pages'

export const revalidate = 300
export const metadata: Metadata = pageMetadata('zh', '/issues', '往期', 'Daily Brief发出过的每一期，可以搜索。')

export default function Page() { return <ArchivePage lang="zh" /> }
