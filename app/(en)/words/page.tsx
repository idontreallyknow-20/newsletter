import type { Metadata } from 'next'
import { pair } from '@/components/site/Page'
import { WordsPage } from '@/components/site/pages'

export const revalidate = 300
export const metadata: Metadata = { title: 'Words worth knowing', description: 'Economics and AI terms, each explained in the words of the issue that used it.', alternates: pair('en', '/words', '/zh/words') }

export default function Page() { return <WordsPage lang="en" /> }
