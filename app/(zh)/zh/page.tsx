import type { Metadata } from 'next'
import Home from '@/components/site/Home'
import { pair } from '@/components/site/Page'

export const revalidate = 300
export const metadata: Metadata = { alternates: pair('zh', '/', '/zh') }

export default function FrontPage() { return <Home lang="zh" /> }
