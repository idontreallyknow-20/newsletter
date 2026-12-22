import type { Metadata } from 'next'
import Home from '@/components/site/Home'
import { pair, siteMetadata } from '@/components/site/Page'

// Kept for five minutes, and refreshed at once when an issue goes out (lib/revalidate.ts).
export const revalidate = 300
export const metadata: Metadata = { alternates: pair('en', '/', '/zh'), openGraph: { ...siteMetadata('en').openGraph, url: '/' } }

export default function FrontPage() { return <Home lang="en" /> }
