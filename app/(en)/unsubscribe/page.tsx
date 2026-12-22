import type { Metadata } from 'next'
import Cut from '@/components/site/Cut'
import Footer from '@/components/site/Footer'
import Header from '@/components/site/Header'
import { inChinese, linkedReader, twin } from '@/lib/reader-page'

export const dynamic = 'force-dynamic'
export async function generateMetadata(props: { searchParams: Promise<Params> }): Promise<Metadata> {
  const q = await props.searchParams, { row } = await linkedReader(q)
  return { title: inChinese(q, q.lang === 'zh' || row?.language === 'zh') ? '退订' : 'Unsubscribe', robots: { index: false, follow: true } }
}

type Params = { email?: string | string[]; token?: string | string[]; lang?: string; page?: string; error?: string }

/** The Unsubscribe link in every email opens this. Nothing changes until the button is pressed. */
export default async function UnsubscribePage(props: { searchParams: Promise<Params> }) {
  const q = await props.searchParams
  // Leaving must work even when reading the row does not, so a database error still shows the button.
  const { reader, row, broken } = await linkedReader(q)
  const zh = inChinese(q, q.lang === 'zh' || row?.language === 'zh')
  const onList = broken || row?.status === 'active' || row?.status === 'pending'
  const link = reader ? `email=${encodeURIComponent(reader.email)}&token=${encodeURIComponent(reader.token)}${q.page ? `&page=${zh ? 'zh' : 'en'}` : ''}` : ''

  return (
    <>
      <Header lang={zh ? 'zh' : 'en'} twin={twin('/unsubscribe', reader ? q : { ...q, email: undefined }, zh)} atOnce />
      <main className="simple simple--cut" id="main" lang={zh ? 'zh-CN' : undefined}>
        <div className="panel">
          {!reader ? (
            <>
              <h1>{zh ? '这个链接不完整。' : 'That link is not complete.'}</h1>
              <p className="copy">{zh ? '请打开任意一期邮件，点最下面的“退订”。如果还是不行，用你邮箱自带的退订按钮也可以。' : 'Open any Daily Brief email and press Unsubscribe at the bottom. If that does not work, the unsubscribe button in your mail app does the same thing.'}</p>
            </>
          ) : !onList ? (
            <>
              <h1>{zh ? '你已经退订了。' : 'You’re already off the list.'}</h1>
              <p className="copy"><strong>{reader.email}</strong>{zh ? '不会再收到任何一期。' : ' gets no issues.'}</p>
              <p className="copy"><a href={zh ? '/zh/subscribe' : '/subscribe'}>{zh ? '重新订阅' : 'Sign up again'}</a></p>
            </>
          ) : (
            <>
              <h1>{zh ? '要退订吗？' : 'Leave the list?'}</h1>
              <p className="copy">{zh ? <>退订后，<strong>{reader.email}</strong>不会再收到任何一期。</> : <><strong>{reader.email}</strong> will get no more issues. It takes effect right away.</>}</p>
              {q.error === 'server' && <p className="field-error" role="alert">{zh ? '刚才没有成功，请再按一次。' : 'That did not go through. Press the button again.'}</p>}
              <form method="post" action="/api/unsubscribe">
                <input type="hidden" name="email" value={reader.email} />
                <input type="hidden" name="token" value={reader.token} />
                {q.page && <input type="hidden" name="read" value={zh ? 'zh' : 'en'} />}
                <input type="hidden" name="page" value="1" />
                <button className="btn btn--sun" type="submit">{zh ? '退订' : 'Unsubscribe'}</button>
              </form>
              {row?.frequency !== 'weekly' && <p className="copy">{zh ? <>也可以<a href={`/preferences?${link}&freq=weekly`}>改成每周一期</a>。</> : <>Too many? <a href={`/preferences?${link}&freq=weekly`}>Switch to one a week</a></>}</p>}
            </>
          )}
        </div>
        <Cut of={reader && !onList ? 'sill-out' : 'sill'} />
      </main>
      <Footer lang={zh ? 'zh' : 'en'} />
    </>
  )
}
