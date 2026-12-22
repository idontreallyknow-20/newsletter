import type { Metadata } from 'next'
import { pageMetadata } from '@/components/site/Page'
import { WordsPage } from '@/components/site/pages'

export const revalidate = 300
export const metadata: Metadata = pageMetadata('en', '/words', 'Words worth knowing', 'Economics and AI terms, each explained in the words of the issue that used it.')

export default function Page() { return <WordsPage lang="en" /> }
