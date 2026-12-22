import type { Metadata } from 'next'
import { pair } from '@/components/site/Page'
import { ArchivePage } from '@/components/site/pages'

export const revalidate = 300
export const metadata: Metadata = { title: '往期', description: 'Daily Brief发出过的每一期，可以搜索。', alternates: pair('zh', '/issues', '/zh/issues') }

export default function Page() { return <ArchivePage lang="zh" /> }
