import type { Metadata } from 'next'
import Footer from '@/components/site/Footer'
import Header from '@/components/site/Header'
import ResubscribeButton from '@/components/ResubscribeButton'
import { inChinese, twin } from '@/lib/reader-page'
import { verifyReaderGrant } from '@/lib/secret'

type Params = { t?: string; lang?: string; page?: string }
const chinese = (q: Params) => inChinese(q, q.lang === 'zh' || (typeof q.t === 'string' && verifyReaderGrant(q.t)?.language === 'zh'))
export async function generateMetadata(props: { searchParams: Promise<Params> }): Promise<Metadata> {
  return { title: chinese(await props.searchParams) ? '已退订' : 'Unsubscribed', robots: { index: false, follow: true } }
}

export default async function UnsubscribedPage(props: { searchParams: Promise<Params> }) {
  const q = await props.searchParams, { t } = q
  const undo = typeof t === 'string' ? verifyReaderGrant(t) : null
  const zh = chinese(q)

  return (
    <>
      <Header lang={zh ? 'zh' : 'en'} twin={twin('/unsubscribed', q, zh)} />
      <main className="simple" id="main" lang={zh ? 'zh-CN' : undefined}>
        <div className="panel">
          <h1>{zh ? '你已退订。' : 'You’re off the list.'}</h1>
          <p className="copy">
            {undo ? <><strong>{undo.email}</strong>{zh ? '不会再收到任何一期。' : ' won’t get any more issues.'}</> : zh ? '你不会再收到任何一期。' : 'You won’t get any more issues.'}
          </p>
          {undo && t && <ResubscribeButton token={t} zh={zh} />}
          <p className="copy"><a href={zh ? '/zh' : '/'}>{zh ? '回到首页' : 'Back to Daily Brief'}</a></p>
        </div>
      </main>
      <Footer lang={zh ? 'zh' : 'en'} />
    </>
  )
}
