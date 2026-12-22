import type { Metadata } from 'next'
import Lost from '@/components/site/Lost'

export const metadata: Metadata = { title: '找不到这一页' }

export default function NotFound() { return <Lost lang="zh" /> }
