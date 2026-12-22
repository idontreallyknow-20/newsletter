import type { Metadata } from 'next'
import Footer from '@/components/site/Footer'
import Header from '@/components/site/Header'
import { inChinese, twin } from '@/lib/reader-page'
import { verifyReaderGrant } from '@/lib/secret'

export const dynamic = 'force-dynamic'
export async function generateMetadata(props: { searchParams: Promise<{ t?: string; lang?: string; page?: string }> }): Promise<Metadata> {
  const q = await props.searchParams, { t, lang } = q
  return { title: inChinese(q, lang === 'zh' || (typeof t === 'string' && verifyReaderGrant(t, 0)?.language === 'zh')) ? '确认邮箱' : 'Confirm your address', robots: { index: false, follow: true } }
}

/** Opened from the "confirm" and "want back in?" emails. The button does it, not the visit. */
export default async function ConfirmPage(props: { searchParams: Promise<{ t?: string; lang?: string; page?: string; done?: string; error?: string; undo?: string }> }) {
  const q = await props.searchParams
  const t = typeof q.t === 'string' ? q.t : ''
  const was = verifyReaderGrant(t, 0), grant = q.done ? null : verifyReaderGrant(t)
  const zh = inChinese(q, q.lang === 'zh' || was?.language === 'zh')
  const back = was && was.purpose !== 'confirm'

  return (
    <>
      <Header lang={zh ? 'zh' : 'en'} twin={twin('/confirm', q, zh)} />
      <main className="simple" id="main" lang={zh ? 'zh-CN' : undefined}>
        <div className="panel">
          {q.done && was ? (
            <>
              <h1>{back ? (zh ? '欢迎回来。' : 'You’re back on the list.') : zh ? '订阅成功。' : 'You’re on the list.'}</h1>
              <p className="copy">{back ? (zh ? '下一期照常发出，多伦多时间早上7点到8点之间。' : 'The next issue goes out as usual, between 7:00 and 8:00 AM Toronto time.') : zh ? '欢迎邮件已经在路上了。' : 'A welcome email is on its way.'}</p>
              <p className="copy"><a href={zh ? '/zh' : '/'}>{zh ? '先看看最近几期' : 'Read a past issue'}</a></p>
            </>
          ) : grant ? (
            <>
              <h1>{back ? (zh ? '想回来吗？' : 'Want back in?') : zh ? '请确认你的邮箱' : 'Confirm your address'}</h1>
              <p className="copy">
                {zh
                  ? <><strong>{grant.email}</strong>将收到{grant.frequency === 'weekly' ? '每周一期' : '每一期'}中文版。</>
                  : <><strong>{grant.email}</strong> will get {grant.frequency === 'weekly' ? 'one issue a week' : 'every issue'}, in {grant.language === 'zh' ? 'Chinese' : 'English'}.</>}
              </p>
              {q.error === 'server' && <p className="field-error" role="alert">{zh ? '刚才没有成功，请再按一次。' : 'That did not go through. Press the button again.'}</p>}
              <form method="post" action="/api/confirm">
                <input type="hidden" name="t" value={t} />
                {q.page && <input type="hidden" name="read" value={zh ? 'zh' : 'en'} />}
                <button className="btn btn--sun" type="submit">{back ? (zh ? '重新订阅' : 'Put me back on the list') : zh ? '确认订阅' : 'Confirm'}</button>
              </form>
              <p className="field-note">{zh ? '随时可以退订，每封邮件底部都有链接。' : 'You can leave at any time from the link at the bottom of every email.'}</p>
            </>
          ) : was?.purpose === 'undo' || q.undo ? (
            <>
              <h1>{zh ? '这个按钮已经失效。' : 'That button no longer works.'}</h1>
              <p className="copy">{zh ? <>退订后一小时内可以直接反悔。现在请<a href="/zh/subscribe">再订阅一次</a>，我们会发一封邮件，按里面的按钮就能回来。</> : <>It works for one hour after you leave. <a href="/subscribe">Sign up again</a> and we will email you a button to come back.</>}</p>
            </>
          ) : !was && q.error !== 'link' ? (
            <>
              <h1>{zh ? '这个链接不完整。' : 'That link is not complete.'}</h1>
              <p className="copy">{zh ? <>请重新打开邮件，按里面的按钮。如果还是不行，<a href="/zh/subscribe">再订阅一次</a>，我们会发一个新的。</> : <>Open the email again and press the button in it. If that does not work, <a href="/subscribe">sign up again</a> and we will send a new one.</>}</p>
            </>
          ) : (
            <>
              <h1>{zh ? '这个链接已经失效。' : 'That link has expired.'}</h1>
              <p className="copy">{zh ? <>确认链接只在7天内有效。<a href="/zh/subscribe">再订阅一次</a>，我们会发一个新的。</> : <>Confirm links work for 7 days. <a href="/subscribe">Sign up again</a> and we will send a new one.</>}</p>
            </>
          )}
        </div>
      </main>
      <Footer lang={zh ? 'zh' : 'en'} />
    </>
  )
}
