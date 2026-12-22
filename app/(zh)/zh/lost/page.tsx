import type { Metadata } from 'next'
import Lost from '@/components/site/Lost'

export const metadata: Metadata = { title: '找不到这一页', robots: { index: false } }

export default function LostPage() { return <Lost lang="zh" /> }
