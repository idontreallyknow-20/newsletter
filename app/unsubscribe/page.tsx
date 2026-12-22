import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import PublicNav from '@/components/PublicNav'
import SiteFooter from '@/components/SiteFooter'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { readerFromLink } from '@/lib/links'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Unsubscribe', robots: { index: false, follow: true } }

type Params = { email?: string | string[]; token?: string | string[]; lang?: string; error?: string }
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

/** The Unsubscribe link in every email opens this. Nothing changes until the button is pressed. */
export default async function UnsubscribePage(props: { searchParams: Promise<Params> }) {
  const q = await props.searchParams
  const reader = readerFromLink({ get: name => one(q[name as keyof Params]) })
  // Leaving must work even when reading the row does not, so a database error still shows the button.
  let row: { status: string; language: string } | undefined, known = true
  if (reader) {
    try {
      [row] = await db.select({ status: subscribers.status, language: subscribers.language }).from(subscribers).where(eq(subscribers.email, reader.email)).limit(1)
    } catch { known = false }
  }
  const zh = q.lang === 'zh' || row?.language === 'zh'
  const onList = !known || row?.status === 'active' || row?.status === 'pending'
  const link = reader ? `email=${encodeURIComponent(reader.email)}&token=${encodeURIComponent(reader.token)}` : ''

  return (
    <>
      <PublicNav />
      <main className="simple" id="main-content" lang={zh ? 'zh-CN' : undefined}>
        <div className="panel">
          <p className="panel-kicker">{zh ? '退订' : 'Unsubscribe'}</p>
          {!reader ? (
            <>
              <h1>{zh ? '这个链接不完整。' : 'That link is not complete.'}</h1>
              <p className="copy">{zh ? '请打开任意一期邮件，点最下面的“退订”。如果还是不行，用你邮箱自带的退订按钮也可以。' : 'Open any issue and press Unsubscribe at the bottom. If that does not work, the unsubscribe button in your mail app does the same thing.'}</p>
            </>
          ) : !onList ? (
            <>
              <h1>{zh ? '你已经退订了。' : 'You’re already off the list.'}</h1>
              <p className="copy"><strong>{reader.email}</strong>{zh ? ' 不会再收到任何一期。' : ' gets no issues.'}</p>
              <p className="copy"><a href={zh ? '/subscribe?lang=zh' : '/subscribe'}>{zh ? '重新订阅' : 'Sign up again'}</a></p>
            </>
          ) : (
            <>
              <h1>{zh ? '要退订吗？' : 'Leave the list?'}</h1>
              <p className="copy">{zh ? <>退订后，<strong>{reader.email}</strong> 不会再收到任何一期。</> : <><strong>{reader.email}</strong> will get no more issues. It takes effect right away.</>}</p>
              {q.error === 'server' && <p className="field-error" role="alert">{zh ? '刚才没有成功，请再按一次。' : 'That did not go through. Press the button again.'}</p>}
              <form method="post" action="/api/unsubscribe">
                <input type="hidden" name="email" value={reader.email} />
                <input type="hidden" name="token" value={reader.token} />
                <input type="hidden" name="page" value="1" />
                <button className="btn btn--sun" type="submit">{zh ? '退订' : 'Unsubscribe'}</button>
              </form>
              <p className="copy">{zh ? <>只是太多了？<a href={`/preferences?${link}&freq=weekly`}>改成每周一期</a></> : <>Too many? <a href={`/preferences?${link}&freq=weekly`}>Switch to one a week</a></>}</p>
            </>
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
