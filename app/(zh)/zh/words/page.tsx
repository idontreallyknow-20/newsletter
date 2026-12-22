import type { Metadata } from 'next'
import { pageMetadata } from '@/components/site/Page'
import { WordsPage } from '@/components/site/pages'

export const revalidate = 300
export const metadata: Metadata = pageMetadata('zh', '/words', '名词解释', '经济和AI的常用词，每个解释都来自当天那一期。')

export default function Page() { return <WordsPage lang="zh" /> }
