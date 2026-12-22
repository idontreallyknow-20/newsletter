import type { Metadata } from 'next'
import { pair } from '@/components/site/Page'
import Privacy from '@/components/site/Privacy'

export const metadata: Metadata = { title: '隐私说明', description: 'Daily Brief保存读者的哪些信息、为什么保存、谁会处理，以及怎样退订或删除。', alternates: pair('zh', '/privacy', '/zh/privacy') }

export default function Page() { return <Privacy lang="zh" /> }
