import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
vi.mock('@/components/PublicNav', () => ({ default: () => null }))
vi.mock('@/components/SiteFooter', () => ({ default: () => null }))
w.useEmailWorld()

const links = async (email: string) => (await import('@/lib/links')).readerLinks(email, w.BASE)
const oneClick = async (url: string, body = 'List-Unsubscribe=One-Click') => {
  const { POST } = await import('@/app/api/unsubscribe/route')
  const u = new URL(url)
  const res = await POST(new Request(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body }))
  await w.settle()
  return { res, u }
}
const status = async (email: string) => (await w.reader(email)).status
const unsubscribePage = (q: URLSearchParams | Record<string, string>) => w.page(() => import('@/app/(en)/unsubscribe/page') as never, q)
const preferencesPage = (q: URLSearchParams | Record<string, string>) => w.page(() => import('@/app/(en)/preferences/page') as never, q)

describe('one-click unsubscribe (RFC 8058)', () => {
  it('works from the address in the List-Unsubscribe header of a real issue', async () => {
    await w.addReader('ada+news@example.com')
    await w.readyIssue('2026-07-15'); w.at('2026-07-15T11:05:00Z'); await w.runSend()
    const mail = w.resend.to('ada+news@example.com')[0]
    expect(mail.headers!['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click')
    const { res } = await oneClick(/^<(https:[^>]+)>$/.exec(mail.headers!['List-Unsubscribe'])![1])
    expect(res.status).toBe(200)
    expect(await status('ada+news@example.com')).toBe('unsubscribed')
  })
  it('is never rate limited, because Gmail posts for many readers from one address', async () => {
    await w.addReaders(60)
    for (let i = 1; i <= 60; i++) expect((await oneClick((await links(`r${i}@example.com`)).oneClick)).res.status).toBe(200)
  })
  it('twice is fine, and an unknown address with a good signature is too', async () => {
    await w.addReader('a@example.com')
    const url = (await links('a@example.com')).oneClick
    expect((await oneClick(url)).res.status).toBe(200); expect((await oneClick(url)).res.status).toBe(200)
    expect((await oneClick((await links('gone@example.com')).oneClick)).res.status).toBe(200)
  })
  it('does not turn a complaint back into an ordinary unsubscribe', async () => {
    await w.addReader('a@example.com', { status: 'complained' })
    await oneClick((await links('a@example.com')).oneClick)
    expect(await status('a@example.com')).toBe('complained')
  })
})

describe('what can happen to a link on its way', () => {
  const variants: [string, (u: string) => string, 'works' | 'fails'][] = [
    ['untouched', u => u, 'works'],
    ['+ turned into a space by a rewriter', u => u.replace('%2B', '+'), 'works'],
    ['wrapped at 78 characters', u => u.replace(/token=(.{20})/, 'token=$1%0D%0A%20'), 'works'],
    ['quoted-printable leftovers', u => u.replace(/token=(.{20})/, 'token=$1%3D%0D%0A'), 'works'],
    ['a full stop or bracket stuck to the end', u => u + '%3E.', 'works'],
    ['capitals in the address', u => u.replace('ada', 'ADA'), 'works'],
    ['one character of the token changed', u => u.slice(0, -1) + (u.endsWith('0') ? '1' : '0'), 'fails'],
    ['token cut short', u => u.slice(0, -10), 'fails'],
    ['no token', u => u.replace(/&token=.*/, ''), 'fails'],
  ]
  it.each(variants)('%s', async (_n, change, expected) => {
    await w.addReader('ada+news@example.com')
    const { res } = await oneClick(change((await links('ada+news@example.com')).oneClick))
    expect(res.status).toBe(expected === 'works' ? 200 : 403)
    expect(await status('ada+news@example.com')).toBe(expected === 'works' ? 'unsubscribed' : 'active')
  })
  it('one reader’s token does nothing for another', async () => {
    await w.addReader('a@example.com'); await w.addReader('b@example.com')
    const a = new URL((await links('a@example.com')).oneClick)
    a.searchParams.set('email', 'b@example.com')
    expect((await oneClick(a.toString())).res.status).toBe(403)
    expect(await status('b@example.com')).toBe('active')
  })
  it('a link signed with the dashboard password, from before EMAIL_TOKEN_SECRET, still unsubscribes', async () => {
    await w.addReader('a@example.com')
    const { signEmailToken } = await import('@/lib/token')
    expect((await oneClick(`${w.BASE}/api/unsubscribe?email=a%40example.com&token=${signEmailToken('a@example.com', w.PASSWORD)}`)).res.status).toBe(200)
  })
  it('an old link to an international address stored unconverted still works', async () => {
    await w.addReader('ada@bücher.de')
    const { signEmailToken } = await import('@/lib/token')
    expect((await oneClick(`${w.BASE}/api/unsubscribe?email=${encodeURIComponent('ada@bücher.de')}&token=${signEmailToken('ada@bücher.de', w.SECRET)}`)).res.status).toBe(200)
    expect(await status('ada@bücher.de')).toBe('unsubscribed')
  })
})

describe('the unsubscribe page', () => {
  it('shows one button, works without JavaScript, and undo brings the settings back', async () => {
    await w.addReader('a@example.com', { language: 'zh', frequency: 'daily' })
    const url = new URL((await links('a@example.com')).unsubscribe)
    const html = await unsubscribePage(url.searchParams)
    expect(html).toContain('action="/api/unsubscribe"'); expect(html).toContain('lang="zh-CN"'); expect(html).toContain('要退订吗')
    expect(html.slice(html.indexOf('<main')).match(/<button/g)).toHaveLength(1) // the header has a search button of its own
    expect(await status('a@example.com')).toBe('active')

    const { POST } = await import('@/app/api/unsubscribe/route')
    const res = await POST(w.form('/api/unsubscribe', { email: 'a@example.com', token: url.searchParams.get('token')!, page: '1' }))
    expect(res.status).toBe(303)
    expect(await status('a@example.com')).toBe('unsubscribed')
    const { path, q } = w.where(res)
    expect(path).toBe('/unsubscribed')
    const after = await w.page(() => import('@/app/(en)/unsubscribed/page') as never, q)
    expect(after).toContain('你已退订'); expect(after).toContain('action="/api/confirm"')

    const confirm = await import('@/app/api/confirm/route')
    await confirm.POST(w.form('/api/confirm', { t: q.get('t')! })); await w.settle()
    expect(await w.reader('a@example.com')).toMatchObject({ status: 'active', language: 'zh', frequency: 'daily' })
    expect(w.resend.mails).toHaveLength(0) // a change of mind is not a new signup
  })
  it('stays in the language the page was switched to, through leaving and coming back', async () => {
    await w.addReader('a@example.com', { language: 'en' })
    const q = new URL((await links('a@example.com')).unsubscribe).searchParams, hidden = (html: string) => Object.fromEntries([...html.matchAll(/<input type="hidden" name="(\w+)" value="([^"]*)"/g)].map(m => [m[1], m[2]]))
    q.set('page', 'zh'); const { POST } = await import('@/app/api/unsubscribe/route'), confirm = await import('@/app/api/confirm/route')
    const gone = w.where(await POST(w.form('/api/unsubscribe', hidden(await unsubscribePage(q))))); expect([gone.path, gone.q.get('page')]).toEqual(['/unsubscribed', 'zh'])
    const after = await w.page(() => import('@/app/(en)/unsubscribed/page') as never, gone.q); expect(after).toContain('你已退订')
    const back = w.where(await confirm.POST(w.form('/api/confirm', hidden(after)))); await w.settle()
    expect(await w.page(() => import('@/app/(en)/confirm/page') as never, back.q)).toContain('欢迎回来')
  })
  it('pressed by someone who was never on the list, it says they are off it and nothing more', async () => {
    const { POST } = await import('@/app/api/unsubscribe/route'), { path, q } = w.where(await POST(w.form('/api/unsubscribe', { ...Object.fromEntries(new URL((await links('a@example.com')).unsubscribe).searchParams), page: '1' })))
    expect(path).toBe('/unsubscribe'); expect(await unsubscribePage(q)).toContain('already off the list')
  })
  it('an undo pressed too late gets its own answer', async () => {
    w.at('2026-07-15T12:00:00Z'); await w.addReader('a@example.com', { status: 'unsubscribed', language: 'zh' })
    const t = (await import('@/lib/links')).undoToken({ email: 'a@example.com', language: 'zh', frequency: 'daily' }), { POST } = await import('@/app/api/confirm/route')
    w.at('2026-07-15T13:00:01Z')
    const html = await w.page(() => import('@/app/(en)/confirm/page') as never, w.where(await POST(w.form('/api/confirm', { t }))).q)
    expect(html).toContain('一小时'); expect(html).not.toContain('7天')
  })
  it('the undo runs out after an hour and can not be edited', async () => {
    w.at('2026-07-15T12:00:00Z')
    await w.addReader('a@example.com', { status: 'unsubscribed' })
    const { undoToken } = await import('@/lib/links')
    const { POST } = await import('@/app/api/confirm/route')
    const t = undoToken({ email: 'a@example.com', language: 'en', frequency: 'daily' })
    const forged = Buffer.from(JSON.stringify(['undo', 'b@example.com', 'en', 'daily', Date.now() + 9e9])).toString('base64url') + '.' + t.split('.')[1]
    expect(w.where(await POST(w.form('/api/confirm', { t: forged }))).q.get('error')).toBe('link')
    w.at('2026-07-15T13:00:01Z')
    expect(w.where(await POST(w.form('/api/confirm', { t }))).q.get('error')).toBe('link')
    expect(await status('a@example.com')).toBe('unsubscribed')
  })
  it('shows nothing about an address to someone without its token', async () => {
    await w.addReader('a@example.com', { language: 'zh' })
    const known = await unsubscribePage({ email: 'a@example.com', token: '0'.repeat(64) }), unknown = await unsubscribePage({ email: 'x@example.com', token: '0'.repeat(64) })
    expect(known).toBe(unknown); expect(known).not.toContain('a@example.com')
  })
  it('opened again after leaving, it says so', async () => {
    await w.addReader('a@example.com', { status: 'unsubscribed' })
    const html = await unsubscribePage(new URL((await links('a@example.com')).unsubscribe).searchParams)
    expect(html).toContain('already off the list'); expect(html).not.toContain('<form')
  })
  it('with the database down it still offers the button', async () => {
    const q = new URL((await links('a@example.com')).unsubscribe).searchParams
    w.breakDatabase()
    expect(await unsubscribePage(q)).toContain('action="/api/unsubscribe"')
  })
})

describe('preferences', () => {
  const save = async (fields: Record<string, string>) => { const { POST } = await import('@/app/api/preferences/route'); return POST(w.form('/api/preferences', fields)) }
  const fieldsFor = async (email: string) => Object.fromEntries(new URL((await links(email)).preferences).searchParams)

  it('an old one-tap link opens the form with that choice picked, and Save makes it', async () => {
    await w.addReader('a@example.com', { frequency: 'daily' })
    const f = await fieldsFor('a@example.com')
    const html = await preferencesPage({ ...f, freq: 'weekly' })
    expect(html).toMatch(/value="weekly"[^>]*checked|checked=""[^>]*value="weekly"/)
    expect((await w.reader('a@example.com')).frequency).toBe('daily')
    const res = await save({ ...f, freq: 'weekly', lang: 'zh' })
    expect(w.where(res)).toMatchObject({ path: '/preferences' })
    expect(await w.reader('a@example.com')).toMatchObject({ frequency: 'weekly', language: 'zh' })
    expect(await preferencesPage(w.where(res).q)).toContain('已保存')
  })
  it('stays in the language the page was switched to, after Save and after a mistake', async () => {
    await w.addReader('a@example.com', { language: 'en' })
    const f = await fieldsFor('a@example.com'), html = await preferencesPage({ ...f, page: 'zh' })
    expect(html).toContain('<input type="hidden" name="read" value="zh"/>'); expect(await preferencesPage(f)).not.toContain('name="read"')
    const saved = w.where(await save({ ...f, freq: 'weekly', lang: 'en', read: 'zh' })).q; expect(saved.get('page')).toBe('zh'); expect(await preferencesPage(saved)).toContain('已保存')
    expect(w.where(await save({ ...f, read: 'zh' })).q.get('page')).toBe('zh'); expect(w.where(await save({ ...f, freq: 'daily', read: 'fr' })).q.get('page')).toBeNull()
  })
  it('never puts someone back on the list', async () => {
    await w.addReader('a@example.com', { status: 'unsubscribed' })
    const f = await fieldsFor('a@example.com')
    await save({ ...f, freq: 'daily', lang: 'zh' })
    expect(await w.reader('a@example.com')).toMatchObject({ status: 'unsubscribed', language: 'en' })
    expect(await preferencesPage(f)).toContain('not on the list')
  })
  it('refuses a wrong token and ignores values it does not know', async () => {
    await w.addReader('a@example.com')
    expect(w.where(await save({ email: 'a@example.com', token: 'x', freq: 'weekly' })).q.get('error')).toBe('link')
    expect(w.where(await save({ ...await fieldsFor('a@example.com'), freq: 'hourly', lang: 'fr' })).q.get('error')).toBe('choice')
    expect(await w.reader('a@example.com')).toMatchObject({ frequency: 'daily', language: 'en' })
  })
  it('works with multipart forms too', async () => {
    await w.addReader('a@example.com')
    const data = new FormData(); for (const [k, v] of Object.entries({ ...await fieldsFor('a@example.com'), freq: 'weekly' })) data.set(k, v)
    const { POST } = await import('@/app/api/preferences/route')
    await POST(new Request(`${w.BASE}/api/preferences`, { method: 'POST', body: data }))
    expect((await w.reader('a@example.com')).frequency).toBe('weekly')
  })
})

describe('the skip link', () => {
  const token = async (date: string) => (await import('@/lib/secret')).signAction(`skip:${date}`)
  it('asks first, then skips that day only', async () => {
    await w.addReader('a@example.com'); await w.readyIssue('2026-07-15'); await w.readyIssue('2026-07-16')
    const { GET, POST } = await import('@/app/api/skip/route')
    const t = await token('2026-07-15')
    const html = await (await GET(w.get(`/api/skip?date=2026-07-15&token=${t}`))).text()
    expect(html).toContain('<form method="post"'); expect(html).toContain('Rates went up')
    expect(await (await POST(w.form('/api/skip', { date: '2026-07-15', token: t }))).text()).toContain('Skipped')
    w.at('2026-07-15T11:05:00Z'); expect((await w.runSend()).body.reason).toBe('skipped')
    expect((await POST(w.form('/api/skip', { date: '2026-07-16', token: t }))).status).toBe(400)
    w.at('2026-07-16T11:05:00Z'); await w.runSend(); expect(w.resend.to('a@example.com')).toHaveLength(1)
  })
  it('after the issue went out it says so instead of claiming nothing was sent', async () => {
    await w.addReader('a@example.com'); await w.readyIssue('2026-07-15'); w.at('2026-07-15T11:05:00Z'); await w.runSend()
    const { POST } = await import('@/app/api/skip/route')
    const res = await POST(w.form('/api/skip', { date: '2026-07-15', token: await token('2026-07-15') }))
    expect(res.status).toBe(409); expect(await res.text()).toContain('already went out')
  })
  const DAY = '2026-07-15'
  /** A run that made the list and then died. */
  const died = async (o: { lock: string; delivery?: string }) => {
    await w.addReader('a@example.com'); await w.addReader('b@example.com'); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`)
    const { createIssue } = await import('@/lib/send-issue'), en = { subject: 'Rates went up', bodyMarkdown: w.BODY }
    await createIssue({ issueDate: DAY, date: DAY, en, frequencies: ['daily'], languages: ['en', 'zh'] })
    await w.sql(`UPDATE sent_emails SET lock_until = $1`, [`${DAY} ${o.lock}`]); if (o.delivery) await w.sql(`UPDATE deliveries SET ${o.delivery} WHERE email = 'a@example.com'`)
    w.at(`${DAY}T11:20:00Z`)
  }
  const skip = async () => { const { POST } = await import('@/app/api/skip/route'); return (await POST(w.form('/api/skip', { date: DAY, token: await token(DAY) }))).status }
  const stop = async () => { const { POST } = await import('@/app/api/preview/route'); return (await POST(w.post('/x', { date: DAY, action: 'skip' }))).status }
  it.each([['the link in the preview', skip], ['the dashboard', stop]])('a run that died before the first email can still be stopped: %s', async (_n, press) => {
    await died({ lock: '11:06:30' })
    const { GET } = await import('@/app/api/preview/route'); expect((await (await GET()).json()).items).toMatchObject([{ sent: false }])
    expect(await press()).toBe(200)
    w.at(`${DAY}T12:05:00Z`); expect((await w.runSend()).body.reason).toBe('skipped'); expect(w.resend.to('a@example.com')).toEqual([])
    const { dailyIssues } = await import('@/lib/archive'); expect(await dailyIssues()).toEqual([]) // nobody has it, so the site doesn't show it either
    w.at('2026-07-16T09:05:00Z'); const { GET: next } = await import('@/app/api/cron/generate/route'); await next(w.cronGet('/x')); expect(w.resend.mails.filter(m => /missed/.test(m.subject))).toEqual([]) // you stopped it
  })
  it('and if it is not stopped, the next run sends the text as it is by then', async () => {
    await died({ lock: '11:06:30' }); await w.sql(`UPDATE drafts SET subject = 'Fixed'`); w.at(`${DAY}T12:05:00Z`); await w.runSend()
    expect(w.resend.to('a@example.com').map(m => m.subject)).toEqual(['Fixed'])
  })
  it.each([['still running', { lock: '11:21:00' }], ['somebody has it', { lock: '11:06:30', delivery: `status = 'sent'` }], ['somebody may have it', { lock: '11:06:30', delivery: `status = 'failed', batch_key = 'k'` }]])('the rest can still be stopped when it is %s', async (_n, o) => {
    await died(o); expect([await skip(), await stop()]).toEqual([200, 200])
    w.at(`${DAY}T12:05:00Z`); expect((await w.runSend()).body.reason).toBe('skipped'); expect(w.resend.mails.filter(m => !m.to.includes('owner@example.com'))).toEqual([])
  })
})
