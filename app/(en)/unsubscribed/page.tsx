import type { Metadata } from 'next'
import Footer from '@/components/site/Footer'
import Header from '@/components/site/Header'
import ResubscribeButton from '@/components/ResubscribeButton'
import { verifyReaderGrant } from '@/lib/secret'

export const metadata: Metadata = { title: 'Unsubscribed', robots: { index: false, follow: true } }

export default async function UnsubscribedPage(props: { searchParams: Promise<{ t?: string; lang?: string }> }) {
  const { t, lang } = await props.searchParams
  const undo = typeof t === 'string' ? verifyReaderGrant(t) : null
  const zh = lang === 'zh' || undo?.language === 'zh'

  return (
    <>
      <Header lang={zh ? 'zh' : 'en'} />
      <main className="simple" id="main" lang={zh ? 'zh-CN' : undefined}>
        <div className="panel">
          <h1>{zh ? '你已退订。' : 'You’re off the list.'}</h1>
          <p className="copy">
            {undo ? <><strong>{undo.email}</strong>{zh ? ' 不会再收到任何一期。' : ' won’t get any more issues.'}</> : zh ? '你不会再收到任何一期。' : 'You won’t get any more issues.'}
          </p>
          {undo && t && <ResubscribeButton token={t} zh={zh} />}
          <p className="copy"><a href={zh ? '/zh' : '/'}>{zh ? '回到首页' : 'Back to Daily Brief'}</a></p>
        </div>
      </main>
      <Footer lang={zh ? 'zh' : 'en'} />
    </>
  )
}
