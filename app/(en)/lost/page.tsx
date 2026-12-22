import type { Metadata } from 'next'
import Lost from '@/components/site/Lost'

// What middleware.ts shows, as a 404, for an address no page has. A page and not
// notFound(), because Next sends notFound() as an empty body that needs a script.
export const metadata: Metadata = { title: 'Page not found', robots: { index: false } }

export default function LostPage() { return <Lost lang="en" /> }
