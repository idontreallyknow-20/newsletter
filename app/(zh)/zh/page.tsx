import type { Metadata } from 'next'
import Home from '@/components/site/Home'
import { pair, siteMetadata } from '@/components/site/Page'

export const revalidate = 300
export const metadata: Metadata = { alternates: pair('zh', '/', '/zh'), openGraph: { ...siteMetadata('zh').openGraph, url: '/zh' } }

export default function FrontPage() { return <Home lang="zh" /> }
