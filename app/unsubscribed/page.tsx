import type { Metadata } from 'next'
import PublicNav from '@/components/PublicNav'
import SiteFooter from '@/components/SiteFooter'
import ResubscribeButton from '@/components/ResubscribeButton'
import { verifyReaderGrant } from '@/lib/secret'

export const metadata: Metadata = { title: 'Unsubscribed', robots: { index: false, follow: true } }

export default async function UnsubscribedPage(props: { searchParams: Promise<{ t?: string; lang?: string }> }) {
  const { t, lang } = await props.searchParams
  const undo = typeof t === 'string' ? verifyReaderGrant(t) : null
  const zh = lang === 'zh' || undo?.language === 'zh'

  return (
    <>
      <PublicNav />
      <main className="simple" id="main-content" lang={zh ? 'zh-CN' : undefined}>
        <div className="panel">
          <p className="panel-kicker">{zh ? '已退订' : 'Unsubscribed'}</p>
          <h1>{zh ? '你已退订。' : 'You’re off the list.'}</h1>
          <p className="copy">
            {undo ? <><strong>{undo.email}</strong>{zh ? ' 不会再收到任何一期。' : ' won’t get any more issues.'}</> : zh ? '你不会再收到任何一期。' : 'You won’t get any more issues.'}
          </p>
          {undo && t && <ResubscribeButton token={t} zh={zh} />}
          <p className="copy"><a href="/">{zh ? '回到首页' : 'Back to Daily Brief'}</a></p>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
