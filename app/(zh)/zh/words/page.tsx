import type { Metadata } from 'next'
import { pair } from '@/components/site/Page'
import { WordsPage } from '@/components/site/pages'

export const revalidate = 300
export const metadata: Metadata = { title: '值得记住的词', description: '经济和AI的常用词，每个解释都来自当天那一期。', alternates: pair('zh', '/words', '/zh/words') }

export default function Page() { return <WordsPage lang="zh" /> }
