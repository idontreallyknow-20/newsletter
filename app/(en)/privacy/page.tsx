import type { Metadata } from 'next'
import { pair } from '@/components/site/Page'
import Privacy from '@/components/site/Privacy'

export const metadata: Metadata = { title: 'Privacy', description: 'What Daily Brief stores about readers, why, who handles it, and how to leave or be erased.', alternates: pair('en', '/privacy', '/zh/privacy') }

export default function Page() { return <Privacy lang="en" /> }
