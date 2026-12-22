import type { Metadata } from 'next'
import Cut from '@/components/site/Cut'
import Footer from '@/components/site/Footer'
import Header from '@/components/site/Header'
import ResubscribeButton from '@/components/ResubscribeButton'
import { inChinese, twin } from '@/lib/reader-page'
import { verifyReaderGrant } from '@/lib/secret'

type Params = { t?: string; lang?: string; page?: string }
/** What the signed undo in the address says, and with `now` at 0 also after its hour is up. Without one, nothing here knows that anybody left. */
const undoIn = (q: Params, now?: number) => (typeof q.t === 'string' ? verifyReaderGrant(q.t, now) : null)
const chinese = (q: Params) => inChinese(q, q.lang === 'zh' || undoIn(q, 0)?.language === 'zh')
export async function generateMetadata(props: { searchParams: Promise<Params> }): Promise<Metadata> {
  const q = await props.searchParams, left = undoIn(q, 0)
  return { title: chinese(q) ? (left ? '已退订' : '退订') : left ? 'Unsubscribed' : 'Unsubscribe', robots: { index: false, follow: true } }
}

export default async function UnsubscribedPage(props: { searchParams: Promise<Params> }) {
  const q = await props.searchParams, { t } = q
  const undo = undoIn(q), left = undoIn(q, 0)
  const zh = chinese(q)

  return (
    <>
      <Header lang={zh ? 'zh' : 'en'} twin={twin('/unsubscribed', q, zh)} atOnce />
      <main className="simple simple--cut" id="main" lang={zh ? 'zh-CN' : undefined}>
        <div className="panel">
          <h1>{left ? (zh ? '你已退订。' : 'You’re off the list.') : zh ? '想退订吗？' : 'Want to leave the list?'}</h1>
          <p className="copy">
            {undo ? <><strong>{undo.email}</strong>{zh ? '不会再收到任何一期。' : ' won’t get any more issues.'}</> : left ? (zh ? '你不会再收到任何一期。' : 'You won’t get any more issues.') : zh ? '打开任意一期邮件，点最下面的“退订”，马上生效。' : 'Open any Daily Brief email and press Unsubscribe at the bottom. It takes effect right away.'}
          </p>
          {undo && t && <ResubscribeButton token={t} zh={zh} read={q.page && (zh ? 'zh' : 'en')} />}
          <p className="copy"><a href={zh ? '/zh' : '/'}>{zh ? '回到首页' : 'Back to Daily Brief'}</a></p>
        </div>
        <Cut of={left ? 'sill-out' : 'sill'} />
      </main>
      <Footer lang={zh ? 'zh' : 'en'} />
    </>
  )
}
