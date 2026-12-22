import type { Metadata } from 'next'
import { pageMetadata } from '@/components/site/Page'
import Privacy from '@/components/site/Privacy'

export const metadata: Metadata = pageMetadata('en', '/privacy', 'Privacy', 'What Daily Brief stores about readers, why, who handles it, and how to leave or be erased.')

export default function Page() { return <Privacy lang="en" /> }
