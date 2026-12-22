import type { Metadata } from 'next'
import { eq } from 'drizzle-orm'
import PublicNav from '@/components/PublicNav'
import SiteFooter from '@/components/SiteFooter'
import { db } from '@/lib/db'
import { subscribers } from '@/lib/schema'
import { readerFromLink } from '@/lib/links'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Email preferences', robots: { index: false, follow: true } }

type Params = { email?: string | string[]; token?: string | string[]; freq?: string; lang?: string; updated?: string; error?: string }
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null

function Choice({ name, value, label, sub, checked, lang }: { name: string; value: string; label: string; sub: string; checked: boolean; lang?: string }) {
  return (
    <label className="choice">
      <input type="radio" name={name} value={value} defaultChecked={checked} />
      <span className="choice-name" lang={lang}>{label}</span>
      <span className="choice-sub">{sub}</span>
    </label>
  )
}

/** Opened from the footer of any email. ?freq= and ?lang= only pick a choice in the form. Save is what changes it. */
export default async function PreferencesPage(props: { searchParams: Promise<Params> }) {
  const q = await props.searchParams
  const reader = readerFromLink({ get: name => one(q[name as keyof Params]) })
  let row: { frequency: string; language: string; status: string } | undefined, broken = false
  if (reader) {
    try {
      [row] = await db.select({ frequency: subscribers.frequency, language: subscribers.language, status: subscribers.status }).from(subscribers).where(eq(subscribers.email, reader.email)).limit(1)
    } catch { broken = true }
  }
  const zh = row ? row.language === 'zh' : q.lang === 'zh'
  const onList = row?.status === 'active' || row?.status === 'pending'
  const asked = !q.updated && (q.freq !== undefined || q.lang !== undefined)
  const weekly = (!q.updated && q.freq ? q.freq : row?.frequency) === 'weekly'
  const language = (!q.updated && (q.lang === 'en' || q.lang === 'zh') ? q.lang : row?.language) === 'zh' ? 'zh' : 'en'

  return (
    <>
      <PublicNav />
      <main className="simple" id="main-content" lang={zh ? 'zh-CN' : undefined}>
        <div className="panel">
          <p className="panel-kicker">{zh ? '订阅设置' : 'Preferences'}</p>
          {broken ? (
            <>
              <h1>{zh ? '现在打不开你的设置。' : 'Your settings won’t load right now.'}</h1>
              <p className="copy">{zh ? '你的设置没有改动，请过几分钟再试。' : 'Nothing has changed. Try the link again in a few minutes.'}</p>
            </>
          ) : reader && onList ? (
            <>
              <h1>{q.updated ? (zh ? '已保存。' : 'Saved.') : zh ? '你想怎么收？' : 'How do you want it?'}</h1>
              <p className="copy">
                {zh ? <><strong>{reader.email}</strong> 的设置。{q.updated ? '从下一期开始生效。' : '按“保存”后才会改。'}</>
                  : <>Settings for <strong>{reader.email}</strong>. {q.updated ? 'They apply from the next issue.' : asked ? 'Press Save to make the change.' : 'Nothing changes until you press Save.'}</>}
              </p>
              {q.error && <p className="field-error" role="alert">{q.error === 'choice' ? (zh ? '请先选一项。' : 'Pick something first.') : zh ? '刚才没有保存成功，请再试一次。' : 'That did not save. Try again.'}</p>}
              <form method="post" action="/api/preferences">
                <input type="hidden" name="email" value={reader.email} />
                <input type="hidden" name="token" value={reader.token} />
                <fieldset className="choices">
                  <legend>{zh ? '多久收一次' : 'How often'}</legend>
                  <Choice name="freq" value="daily" checked={!weekly} label={zh ? '每天' : 'Daily'} sub={zh ? '每一期都收' : 'Every issue'} />
                  <Choice name="freq" value="weekly" checked={weekly} label={zh ? '每周' : 'Weekly'} sub={zh ? '每周一期' : 'One issue a week'} />
                </fieldset>
                <fieldset className="choices">
                  <legend>{zh ? '语言' : 'Language'}</legend>
                  <Choice name="lang" value="en" checked={language === 'en'} label="English" sub={zh ? '英文版' : 'English edition'} lang="en" />
                  <Choice name="lang" value="zh" checked={language === 'zh'} label="中文" sub={zh ? '简体中文版' : 'Simplified Chinese edition'} lang="zh-CN" />
                </fieldset>
                <button className="btn btn--sun" type="submit">{zh ? '保存' : 'Save'}</button>
              </form>
              <p className="copy"><a href={`/unsubscribe?email=${encodeURIComponent(reader.email)}&token=${encodeURIComponent(reader.token)}`}>{zh ? '退订' : 'Unsubscribe'}</a></p>
            </>
          ) : reader ? (
            <>
              <h1>{zh ? '你目前没有订阅。' : 'You’re not on the list.'}</h1>
              <p className="copy"><strong>{reader.email}</strong>{zh ? ' 现在收不到任何一期。' : ' gets no issues right now.'} <a href={zh ? '/subscribe?lang=zh' : '/subscribe'}>{zh ? '重新订阅' : 'Sign up again'}</a></p>
            </>
          ) : (
            <>
              <h1>{q.error || q.token ? (zh ? '这个链接不完整。' : 'That link is not complete.') : zh ? '管理你的订阅' : 'Manage your subscription'}</h1>
              <p className="copy">{zh ? '打开任意一期邮件，点最下面的“订阅设置”，就能改收信频率和语言，不需要密码。' : 'Open any issue and press Preferences at the bottom. You can change how often it comes and in which language. No password needed.'}</p>
            </>
          )}
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
