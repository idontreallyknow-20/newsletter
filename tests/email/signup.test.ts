import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'
import { normalizeEmail, isValidEmail, suggestEmail } from '@/lib/validate-email'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const OK = { status: 200, body: { success: true } }
const BAD = { status: 400, body: { error: 'Valid email is required' } }
const long = (n: number) => 'a'.repeat(n)

describe('addresses that must work', () => {
  it.each([
    ['plain', 'ada@example.com', 'ada@example.com'],
    ['plus', 'ada+news@example.com', 'ada+news@example.com'],
    ['dots', 'a.d.a@mail.example.co.uk', 'a.d.a@mail.example.co.uk'],
    ['capitals', 'Ada@Example.COM', 'ada@example.com'],
    ['spaces around', '  ada@example.com \n', 'ada@example.com'],
    ['pasted with a name', 'Ada Lovelace <ada@example.com>', 'ada@example.com'],
    ['pasted with a quoted name', '"Lovelace, Ada" <ada@example.com>', 'ada@example.com'],
    ['pasted mailto', 'mailto:ada@example.com', 'ada@example.com'],
    ['Chinese keyboard', 'ada＠example。com', 'ada@example.com'],
    ['invisible character', 'ada\u200b@example.com', 'ada@example.com'],
    ['apostrophe', "o'brien@example.com", "o'brien@example.com"],
    ['international domain', 'ada@bücher.de', 'ada@xn--bcher-kva.de'],
    ['Chinese domain', 'ada@例子.中国', 'ada@xn--fsqu00a.xn--fiqs8s'],
    ['64 before the @', `${long(64)}@example.com`, `${long(64)}@example.com`],
  ])('%s', async (_n, typed, stored) => {
    expect(await w.subscribe({ email: typed, language: 'en', frequency: 'daily' })).toEqual(OK)
    expect((await w.sql<{ email: string }>('SELECT email FROM subscribers')).map(r => r.email)).toEqual([stored])
    expect(w.resend.to(stored)).toHaveLength(1)
  })
  it('exactly 254 characters passes and 255 does not', () => {
    const at = (n: number) => { let e = `${long(64)}@`; while (e.length < n - 4 - 61) e += long(60) + '.'; return e + long(n - 4 - e.length) + '.com' }
    expect(at(254)).toHaveLength(254); expect(isValidEmail(at(254))).toBe(true)
    expect(at(255)).toHaveLength(255); expect(isValidEmail(at(255))).toBe(false)
  })
})

describe('addresses that must not', () => {
  it.each([
    ['empty', ''], ['spaces', '   '], ['no @', 'ada.example.com'], ['two @', 'ada@b@example.com'], ['no dot', 'ada@example'],
    ['trailing dot', 'ada@example.com.'], ['comma for dot', 'ada@example,com'], ['double dot', 'ada@example..com'], ['dot first', '.ada@example.com'],
    ['65 before the @', `${long(65)}@example.com`], ['script tag', '<script>alert(1)</script>@example.com'], ['quotes', '"ada"@example.com'],
    ['SQL', "x'; DROP TABLE subscribers;--@example.com"], ['header injection', 'ada@example.com\r\nBcc: all@example.com'],
    ['number for a domain', 'ada@127.0.0.1'], ['array', ['ada@example.com']], ['object', { a: 1 }], ['number', 42], ['null', null],
  ])('%s', async (_n, typed) => {
    expect(await w.subscribe({ email: typed, language: 'en', frequency: 'daily' })).toEqual(BAD)
    expect(await w.sql('SELECT 1 FROM subscribers')).toHaveLength(0)
    expect(w.resend.mails).toHaveLength(0)
  })
})

describe('did you mean', () => {
  it.each([
    ['ada@gmial.com', 'ada@gmail.com'], ['ada@gmai.com', 'ada@gmail.com'], ['ada@gmail.con', 'ada@gmail.com'], ['ada@gmail,com', 'ada@gmail.com'],
    ['ada@gmail.com.', 'ada@gmail.com'], ['ada@hotmial.com', 'ada@hotmail.com'], ['ada@outlok.com', 'ada@outlook.com'], ['ada@yaho.ca', 'ada@yahoo.ca'], ['ada@example,com', 'ada@example.com'],
  ])('%s', (typed, meant) => expect(suggestEmail(typed)).toBe(meant))
  it.each(['ada@gmail.com', 'ada@mail.com', 'ada@ymail.com', 'ada@example.com', 'ada@utoronto.ca', 'ada@163.com', 'ada@139.com', 'ada@live.cn', 'ada', '', 'a@b@gmail.com'])('leaves %s alone', e => expect(suggestEmail(e)).toBeNull())
  it('never blocks: a misspelled domain can still sign up', async () => {
    expect(await w.subscribe({ email: 'ada@gmial.com' })).toEqual(OK)
  })
})

describe('odd requests', () => {
  const send = async (req: Request) => { const { POST } = await import('@/app/api/subscribe/route'); const r = await POST(req); await w.settle(); return r }
  it('1 MB of text is refused', async () => {
    expect((await send(w.post('/api/subscribe', { email: 'a@example.com', name: long(1_000_000) }))).status).toBe(413)
    expect(await w.sql('SELECT 1 FROM subscribers')).toHaveLength(0)
  })
  it('broken JSON, no body, an array and a bare string are a 400, not a crash', async () => {
    for (const body of ['{', '', '[]', '"ada@example.com"', 'null']) expect((await send(w.post('/api/subscribe', body))).status).toBe(400)
  })
  it('a text/plain request still works, for sites that avoid a CORS preflight', async () => {
    expect((await send(w.post('/api/subscribe', { email: 'a@example.com' }, { 'content-type': 'text/plain' }))).status).toBe(200)
  })
  it('extra fields can not set the status or anything else', async () => {
    await w.subscribe({ email: 'a@example.com', status: 'complained', id: 999, consentSource: 'x', confirmedAt: '2020-01-01' })
    expect(await w.reader('a@example.com')).toMatchObject({ status: 'active', consent_source: 'site', confirmed_at: null })
  })
  it('a line break in the name can not reach a header', async () => {
    await w.subscribe({ email: 'a@example.com', name: 'Ada\r\nBcc: x@example.com' })
    expect((await w.reader('a@example.com') as unknown as { name: string }).name).toBe('Ada Bcc: x@example.com')
  })
  it('a filled honeypot looks like success and does nothing', async () => {
    expect(await w.subscribe({ email: 'bot@example.com', website: 'https://spam.example' })).toEqual(OK)
    expect(await w.sql('SELECT 1 FROM subscribers')).toHaveLength(0)
  })
  it('database down is an honest error', async () => {
    w.breakDatabase()
    expect(await w.subscribe({ email: 'a@example.com' })).toEqual({ status: 500, body: { error: 'Subscription failed' } })
  })
  it('email provider down: the reader is still on the list, and the failure is logged', async () => {
    w.resend.plan = () => 'network'
    expect(await w.subscribe({ email: 'a@example.com' })).toEqual(OK)
    expect((await w.reader('a@example.com')).status).toBe('active')
    expect(await w.sql(`SELECT 1 FROM send_log WHERE job='signup' AND status='error'`)).toHaveLength(1)
  })
  it('a short provider hiccup is retried with the same key, so there is one welcome', async () => {
    w.resend.plan = ({ n }) => n === 1 ? 'lost-reply' : null
    await w.subscribe({ email: 'a@example.com' })
    expect(w.resend.calls).toHaveLength(2)
    expect(w.resend.to('a@example.com')).toHaveLength(1)
  })
})

describe('every language and frequency', () => {
  for (const language of ['en', 'zh']) for (const frequency of ['daily', 'weekly', 'both']) {
    it(`${language} ${frequency}`, async () => {
      await w.subscribe({ email: 'a@example.com', language, frequency })
      expect(await w.reader('a@example.com')).toMatchObject({ language, frequency, status: 'active' })
      const [mail] = w.resend.to('a@example.com')
      expect(mail.html).toContain(language === 'zh' ? 'lang="zh-CN"' : 'lang="en-CA"')
      expect(mail.text!.length).toBeGreaterThan(200)
      expect(mail.headers).toMatchObject({ 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' })
      const weekly = language === 'zh' ? '每周一期' : 'the weekly issue'
      expect(mail.text!.includes(weekly)).toBe(frequency === 'weekly')
    })
  }
  it('missing or unknown values fall back to English and weekly, as before', async () => {
    await w.subscribe({ email: 'a@example.com', language: 'fr', frequency: 'hourly' })
    expect(await w.reader('a@example.com')).toMatchObject({ language: 'en', frequency: 'weekly' })
  })
})

describe('someone we already know', () => {
  it('an active reader gets no email and keeps their settings', async () => {
    await w.addReader('a@example.com', { language: 'zh', frequency: 'weekly' })
    await w.subscribe({ email: 'a@example.com', language: 'en', frequency: 'daily' })
    expect(await w.reader('a@example.com')).toMatchObject({ language: 'zh', frequency: 'weekly' })
    expect(w.resend.mails).toHaveLength(0)
  })
  it.each(['bounced', 'complained'])('%s stays that way and is never mailed', async status => {
    await w.addReader('a@example.com', { status })
    await w.subscribe({ email: 'a@example.com' })
    expect((await w.reader('a@example.com')).status).toBe(status)
    expect(w.resend.mails).toHaveLength(0)
  })
  it.each(['unsubscribed', 'archived'])('%s gets one "want back in?" email, and the button is what brings them back', async status => {
    await w.addReader('a@example.com', { status })
    await w.subscribe({ email: 'a@example.com', language: 'zh', frequency: 'daily' })
    expect((await w.reader('a@example.com')).status).toBe(status)
    const t = w.linkIn(w.resend.to('a@example.com')[0].html, '/confirm').searchParams.get('t')!
    const { POST } = await import('@/app/api/confirm/route')
    const res = await POST(w.form('/api/confirm', { t }))
    expect(w.where(res)).toMatchObject({ path: '/confirm' })
    expect(await w.reader('a@example.com')).toMatchObject({ status: 'active', language: 'zh', frequency: 'daily', consent_source: 'confirmed' })
  })
  it('a stranger can not use the form to flood someone: three emails a day at most', async () => {
    await w.addReader('a@example.com', { status: 'unsubscribed' })
    for (let i = 0; i < 8; i++) await w.subscribe({ email: 'a@example.com' }, `198.51.100.${i}`)
    expect(w.resend.to('a@example.com')).toHaveLength(3)
  })
})

describe('double opt-in', () => {
  it('a Chinese link still opens in Chinese once it has expired, been cut short or was sent before it said so', async () => {
    w.at('2026-07-01T12:00:00Z'); await w.setting('double_opt_in', 'true'); await w.subscribe({ email: 'a@example.com', language: 'zh' })
    const q = w.linkIn(w.resend.to('a@example.com')[0].html, '/confirm').searchParams, open = (p: Record<string, string>) => w.page(() => import('@/app/(en)/confirm/page') as never, p)
    expect(q.get('lang')).toBe('zh'); expect(await open(Object.fromEntries(q))).toContain('请确认你的邮箱')
    expect(await open({ t: q.get('t')! })).toContain('请确认你的邮箱') // the links already in inboxes
    w.at('2026-07-09T12:00:00Z')
    expect(await open(Object.fromEntries(q))).toContain('这个链接已经失效'); expect(await open({ t: q.get('t')! })).toContain('这个链接已经失效'); expect(await open({ lang: 'zh', t: q.get('t')!.slice(0, 20) })).toContain('这个链接不完整')
  })
  it('confirming once or twice makes one active reader and one welcome', async () => {
    await w.setting('double_opt_in', 'true')
    await w.subscribe({ email: 'a@example.com', language: 'en', frequency: 'daily' })
    const t = w.linkIn(w.resend.to('a@example.com')[0].html, '/confirm').searchParams.get('t')!
    const { GET, POST } = await import('@/app/api/confirm/route')
    await GET(w.get(`/api/confirm?t=${t}`))
    expect((await w.reader('a@example.com')).status).toBe('pending') // a scanner opening it changes nothing
    for (let i = 0; i < 2; i++) { const r = await POST(w.form('/api/confirm', { t })); await w.settle(); expect(w.where(r).q.get('done')).toBe('1') }
    expect(await w.reader('a@example.com')).toMatchObject({ status: 'active', consent_source: 'confirmed' })
    expect(w.resend.to('a@example.com').map(m => m.subject)).toEqual(['Confirm your Daily Brief subscription', 'Welcome to Daily Brief'])
  })
  it('says { confirm: true } for everyone alike', async () => {
    await w.setting('double_opt_in', 'true')
    await w.addReader('here@example.com')
    for (const [i, email] of ['here@example.com', 'new@example.com'].entries()) expect(await w.subscribe({ email }, `203.0.113.${i}`)).toEqual({ status: 200, body: { success: true, confirm: true } })
  })
})

describe('rate limit', () => {
  it('lets ten through in a minute, then answers 429 whatever the address is', async () => {
    const statuses = []
    for (let i = 0; i < 12; i++) statuses.push((await w.subscribe({ email: `n${i}@example.com` })).status)
    expect(statuses).toEqual([...Array(10).fill(200), 429, 429])
    expect((await w.subscribe({ email: 'other@example.com' }, '198.51.100.7')).status).toBe(200)
  })
  it('a Chinese reader without JavaScript stays on the Chinese page', async () => {
    const { POST } = await import('@/app/api/subscribe/route'), seen: string[] = []
    for (let i = 0; i < 11; i++) { const r = w.where(await POST(w.form('/api/subscribe', { email: `n${i}@example.com`, page: 'zh' }))); seen.push(`${r.path} ${r.q.get('state')}`) }
    await w.settle(); expect(seen).toEqual([...Array(10).fill('/zh/subscribe done'), '/zh/subscribe fail'])
  })
  it('keeps no address or IP in the table, and opens again after the window', async () => {
    const { rateLimit } = await import('@/lib/rate-limit')
    w.at('2026-07-15T11:00:00Z')
    expect([await rateLimit('ip:203.0.113.9', 1, 60_000), await rateLimit('ip:203.0.113.9', 1, 60_000)]).toEqual([true, false])
    expect(JSON.stringify(await w.sql('SELECT * FROM rate_limits'))).not.toContain('203.0.113')
    w.at('2026-07-15T11:01:01Z')
    expect(await rateLimit('ip:203.0.113.9', 1, 60_000)).toBe(true)
  })
  it('counts in memory when the database is down', async () => {
    w.breakDatabase()
    const { rateLimit } = await import('@/lib/rate-limit')
    expect([await rateLimit('k', 2, 60_000), await rateLimit('k', 2, 60_000), await rateLimit('k', 2, 60_000)]).toEqual([true, true, false])
  })
})

it('normalizeEmail is stable: doing it twice changes nothing', () => {
  for (const e of ['Ada <ADA@Bücher.de>', 'ada+x@例子.中国', ' a@b.co ']) expect(normalizeEmail(normalizeEmail(e))).toBe(normalizeEmail(e))
})
