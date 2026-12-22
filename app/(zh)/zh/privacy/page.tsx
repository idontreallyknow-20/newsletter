import type { Metadata } from 'next'
import { pageMetadata } from '@/components/site/Page'
import Privacy from '@/components/site/Privacy'

export const metadata: Metadata = pageMetadata('zh', '/privacy', '隐私说明', 'Daily Brief保存读者的哪些信息、为什么保存、谁会处理，以及怎样退订或删除。')

export default function Page() { return <Privacy lang="zh" /> }
