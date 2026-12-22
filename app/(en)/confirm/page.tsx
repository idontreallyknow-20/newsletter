import type { Metadata } from 'next'
import Footer from '@/components/site/Footer'
import Header from '@/components/site/Header'
import NextPaper from '@/components/site/NextPaper'
import Sheet from '@/components/site/Sheet'
import { dailyEntry, longEntry } from '@/components/site/entry'
import { ARTICLES } from '@/lib/articles'
import { COPY, dateText } from '@/lib/copy'
import { coverMap } from '@/lib/cover-map'
import { press, soon } from '@/lib/first-issue'
import { readerLinks } from '@/lib/links'
import { find, inChinese, twin } from '@/lib/reader-page'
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
  const was = verifyReaderGrant(t, 0), grant = verifyReaderGrant(t)
  const zh = inChinese(q, q.lang === 'zh' || was?.language === 'zh'), lang = zh ? 'zh' : 'en', c = COPY[lang].first
  const back = was && was.purpose !== 'confirm'

  // Only a link that still works may look its reader up. An old one says what it was for and nothing more.
  const [{ row }, { issues, next }] = await Promise.all([grant ? soon(() => find(grant.email), { row: undefined, broken: true }) : { row: undefined }, press()])
  const left = q.done && row && row.status !== 'active' && row.status !== 'pending'
  const on = !left && ((q.done && was) || row?.status === 'active'), already = on && !q.done
  const asks = !on && !left && grant
  // Until the button is pressed the record still holds what they had before they left. The link holds what they asked for now.
  const now = asks ? was : row ?? was, has = { weekly: now?.frequency === 'weekly', zh: now?.language === 'zh' }
  const date = next(has.weekly)
  const last = zh ? issues.filter(i => i.hasZh).map(i => ({ ...i, subject: i.subjectZh!, body: i.bodyZh! }))[0] : issues[0]
  const entry = last ? dailyEntry(lang, last, coverMap(issues)) : longEntry(lang, ARTICLES[0], coverMap(issues))
  const preferences = grant ? `${readerLinks(grant.email, '').preferences}${q.page ? `&page=${lang}` : ''}` : zh ? '/preferences?lang=zh' : '/preferences'

  return (
    <>
      <Header lang={lang} twin={twin('/confirm', q, zh)} atOnce />
      <main className="first" id="main" lang={zh ? 'zh-CN' : undefined}>
        <div className="first-say">
          {on ? (
            <>
              <h1>{already ? (zh ? '你已经订阅了。' : 'You’re already on the list.') : back ? (zh ? '欢迎回来。' : 'You’re back on the list.') : zh ? '订阅成功。' : 'You’re on the list.'}</h1>
              <p className="first-due">{date ? c.due(dateText(date, lang, { weekday: 'long', month: 'long', day: 'numeric' }).replace(/ (?=\d+$)/, '\u00a0'), !back && !already) : c.someday}</p>
              <p>{c.gets(has.weekly, has.zh)} <a href={preferences}>{c.change}</a></p>
              {!back && !already && <p>{c.welcome}</p>}
            </>
          ) : asks ? (
            <>
              <h1>{back ? (zh ? '想回来吗？' : 'Want back in?') : zh ? '请确认你的邮箱' : 'Confirm your address'}</h1>
              <p className="first-due">
                {zh
                  ? <><strong>{asks.email}</strong>将收到{asks.frequency === 'weekly' ? '每周一期' : '每一期'}{asks.language === 'zh' ? '中文版' : '英文版'}。</>
                  : <><strong>{asks.email}</strong> will get {asks.frequency === 'weekly' ? 'one issue a week' : 'every issue'}, in {asks.language === 'zh' ? 'Chinese' : 'English'}.</>}
              </p>
              {q.error === 'server' && <p className="field-error" role="alert">{zh ? '刚才没有成功，请再按一次。' : 'That did not go through. Press the button again.'}</p>}
              <form method="post" action="/api/confirm">
                <input type="hidden" name="t" value={t} />
                {q.page && <input type="hidden" name="read" value={lang} />}
                <button className="btn btn--sun" type="submit">{back ? (zh ? '重新订阅' : 'Put me back on the list') : zh ? '确认订阅' : 'Confirm'}</button>
              </form>
              <p>{zh ? '随时可以退订，每封邮件底部都有链接。' : 'You can leave at any time from the link at the bottom of every email.'}</p>
            </>
          ) : left ? (
            <>
              <h1>{zh ? '你目前没有订阅。' : 'You’re not on the list.'}</h1>
              <p className="first-due"><strong>{grant!.email}</strong>{zh ? '现在收不到任何一期。' : ' gets no issues right now.'} <a href={zh ? '/zh/subscribe' : '/subscribe'}>{zh ? '重新订阅' : 'Sign up again'}</a></p>
            </>
          ) : was?.purpose === 'undo' || q.undo ? (
            <>
              <h1>{zh ? '这个按钮已经失效。' : 'That button no longer works.'}</h1>
              <p className="first-due">{zh ? <>退订后一小时内可以直接反悔。现在请<a href="/zh/subscribe">再订阅一次</a>，我们会发一封邮件，按里面的按钮就能回来。</> : <>It worked for one hour after you left. <a href="/subscribe">Sign up again</a> and we will email you a button to come back.</>}</p>
            </>
          ) : !was && q.error !== 'link' ? (
            <>
              <h1>{zh ? '这个链接不完整。' : 'That link is not complete.'}</h1>
              <p className="first-due">{zh ? <>请重新打开邮件，按里面的按钮。如果还是不行，<a href="/zh/subscribe">再订阅一次</a>，我们会发一个新的。</> : <>Open the email again and press the button in it. If that does not work, <a href="/subscribe">sign up again</a> and we will send a new one.</>}</p>
            </>
          ) : (
            <>
              <h1>{zh ? '这个链接已经失效。' : 'That link has expired.'}</h1>
              <p className="first-due">{zh ? <>{back ? '邮件里的按钮' : '确认链接'}只在7天内有效。<a href="/zh/subscribe">再订阅一次</a>，我们会发一个新的。</> : <>{back ? 'The button in that email worked for 7 days.' : 'Confirm links work for 7 days.'} <a href="/subscribe">Sign up again</a> and we will send a new one.</>}</p>
            </>
          )}
        </div>
        <div className="first-desk" data-lands={q.done && on && date ? '' : undefined}>
          {date && (on || asks) && <NextPaper lang={lang} date={date} place={on ? undefined : back ? c.placeBack : c.place} />}
          {!(asks && date) && <div className="first-last"><p>{!last ? c.long : on ? c.until : asks ? c.unsure : c.anyway}</p><Sheet entry={entry} lang={lang} /></div>}
        </div>
      </main>
      <Footer lang={lang} />
    </>
  )
}
