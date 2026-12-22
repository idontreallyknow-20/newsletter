import { describe, expect, it, vi } from 'vitest'
import { readdirSync } from 'node:fs'
import { ARTICLES } from '@/lib/articles'
import { COPY } from '@/lib/copy'
import { lostPage } from '@/lib/public-paths'
import { isAdminPath } from '@/lib/admin-paths'
import * as w from '../email/harness'

vi.mock('@/lib/db', async () => ({ db: (await import('../email/harness')).db }))
vi.mock('next/font/local', () => ({ default: () => ({ variable: '' }) }))
w.useEmailWorld()

const put = (o: { date?: string | null; slug?: string; status?: string; zh?: boolean; subject?: string }) => w.sql(
  'INSERT INTO sent_emails (subject, body_markdown, slug, issue_date, status, subject_zh, body_markdown_zh) VALUES ($1,$2,$3,$4,$5,$6,$7)',
  [o.subject ?? 'Rates "hold"', w.BODY, o.slug ?? 'rates', o.date === undefined ? '2026-12-17' : o.date, o.status ?? 'sent', o.zh ? '利率不变' : null, o.zh ? w.BODY_ZH : null])
// Far enough ahead that it never becomes a morning that is over.
const DAY = '2036-12-23'
const get = (path: string) => new Request(w.BASE + path)
const read = async (r: Response) => ({ status: r.status, body: await r.json() })

describe('what the public site may show', () => {
  it('only issues that went out on a date', async () => {
    await put({ slug: 'yes' }); await put({ slug: 'some-missed', date: '2026-12-16', status: 'partial' })
    await put({ slug: 'archived', date: '2026-12-15', status: 'archived' }); await put({ slug: 'failed', date: '2026-12-14', status: 'failed' })
    await put({ slug: 'sending', date: '2026-12-13', status: 'sending' }); await put({ slug: 'one-off', date: null })
    const { dailyIssues, dailyIssue } = await import('@/lib/archive')
    expect((await dailyIssues()).map(i => i.slug)).toEqual(['yes', 'some-missed', 'sending'])
    for (const s of ['archived', 'failed', 'one-off', "' OR 1=1 --"]) expect(await dailyIssue(s)).toBeNull()
  })
  it('a broken database is an error, not an empty archive', async () => {
    w.breakDatabase()
    const { dailyIssues } = await import('@/lib/archive')
    await expect(dailyIssues()).rejects.toThrow()
  })
  it('the feed is well formed and holds the daily text', async () => {
    await put({ subject: 'Fish & <chips> ]]>' })
    const { GET } = await import('@/app/feed.xml/route')
    const xml = await (await GET()).text()
    expect(xml).toContain('<title>Fish &amp; &lt;chips&gt; ]]&gt;</title>')
    expect(xml).toContain('<content:encoded><![CDATA[')
    expect(xml.match(/<item>/g)).toHaveLength(9)
    expect(xml).not.toMatch(/reader\d+@/)
  })
  it('an issue in the feed opens with who wrote it, and whose “I” it is', async () => {
    await put({ slug: 'says-i', subject: 'Says I' }); await w.sql(`UPDATE sent_emails SET body_markdown = 'Yesterday I told you to wait.'`)
    const { GET } = await import('@/app/feed.xml/route'), said = async () => /<title>Says I<\/title>[\s\S]*?<content:encoded><!\[CDATA\[([\s\S]*?)\]\]>/.exec(await (await GET()).text())![1]
    expect((await said()).startsWith(`<p><em>${COPY.en.issue.by} ${COPY.en.issue.voice}</em></p><p>Yesterday I`)).toBe(true)
    await w.sql(`UPDATE sent_emails SET body_markdown = 'The Bank held.'`); expect(await said()).toContain(`<p><em>${COPY.en.issue.by}</em></p>`)
  })
  it('a share picture may change, so nobody keeps one for a year', async () => {
    const { card } = await import('@/app/share/card')
    for (const cover of [undefined, 'gate'] as const) { const c = (await card({ title: 'Rates', foot: 'December 17', cover })).headers.get('cache-control')!; expect(c).toBe('public, max-age=86400, stale-while-revalidate=604800') }
  })
  it('the sitemap pairs an issue with its Chinese edition only when there is one', async () => {
    await put({ slug: 'both', zh: true }); await put({ slug: 'english', date: '2026-12-16' })
    const { default: sitemap } = await import('@/app/sitemap')
    const urls = (await sitemap()).map(u => new URL(u.url).pathname)
    expect(urls).toEqual(expect.arrayContaining(['/issues/both', '/zh/issues/both', '/issues/english', '/privacy', '/zh/privacy']))
    expect(urls).not.toContain('/zh/issues/english')
    expect(urls.filter(u => /dashboard|kit|settings|unsubscribe/.test(u))).toEqual([])
    expect(new Set(urls).size).toBe(urls.length)
  })
})

describe('an address nobody has', () => {
  it('gets the missing page in its own language, as a 404', async () => {
    const { middleware } = await import('@/middleware'), { NextRequest } = await import('next/server')
    for (const [path, page] of [['/nope', '/lost'], ['/about/x', '/lost'], ['/lost', '/lost'], ['/zh/nope/x', '/zh/lost'], ['/zhou', '/lost'], ['/issues/%', '/lost'], ['/zh/issues/%zz', '/zh/lost']]) {
      const r = await middleware(new NextRequest(w.BASE + path))
      expect([path, r.status, new URL(r.headers.get('x-middleware-rewrite')!).pathname]).toEqual([path, 404, page])
    }
  })
  it('an address shaped like a file of another site gets the missing page too', async () => {
    const { middleware } = await import('@/middleware'), { NextRequest } = await import('next/server')
    for (const [path, page] of [['/index.html', '/lost'], ['/index.htm', '/lost'], ['/wp-login.php', '/lost'], ['/a/b.aspx', '/lost'], ['/zh/index.html', '/zh/lost']]) {
      const r = await middleware(new NextRequest(w.BASE + path))
      expect([path, r.status, r.headers.get('x-middleware-rewrite') && new URL(r.headers.get('x-middleware-rewrite')!).pathname]).toEqual([path, 404, page])
    }
  })
  it('an issue’s address with a stray ending goes to the issue, and an explainer in Chinese to the English one', async () => {
    const { middleware } = await import('@/middleware'), { NextRequest } = await import('next/server')
    const go = async (path: string) => { const r = await middleware(new NextRequest(w.BASE + path)); return [path, r.status, r.headers.get('location')?.replace(w.BASE, '') ?? null] }
    for (const end of ['.', '%20', ')', ',', ').', '%E3%80%82', '%', ';']) expect(await go(`/issues/rates-hold${end}`)).toEqual([`/issues/rates-hold${end}`, 308, '/issues/rates-hold'])
    expect(await go('/zh/issues/rates-hold.?utm_source=x')).toEqual(['/zh/issues/rates-hold.?utm_source=x', 308, '/zh/issues/rates-hold?utm_source=x'])
    for (const fine of ['/issues/rates-hold', '/issues', '/issues/rates-hold/opengraph-image-1x1']) expect((await go(fine))[1]).toBe(200)
    const { default: Page } = await import('@/app/(zh)/zh/issues/[slug]/page')
    await expect(Page({ params: Promise.resolve({ slug: ARTICLES[0].slug }) })).rejects.toMatchObject({ digest: expect.stringContaining(`;/issues/${ARTICLES[0].slug};`) })
  })
  it('never hides a page, a file or a picture the site has', () => {
    const files = (['(en)', '(zh)', '(admin)', 'feed.xml', 'search.json'] as const).flatMap(d => readdirSync(`app/${d}`, { recursive: true, encoding: 'utf8' }).map(f => `/${d}/${f}`)).filter(f => /\/(?:page|route|opengraph-image)\.tsx?$/.test(f) && !/\blost\b/.test(f))
    const paths = files.map(f => f.replace(/\/\([a-z]+\)/, '').replace(/\/(?:page|route)\.tsx?$/, '').replace(/\.tsx?$/, '-1x1kc8').replace('[slug]', 'some-issue') || '/')
    expect(paths.length).toBeGreaterThan(20)
    expect([...paths, '/joseph.jpg', '/robots.txt', '/_next/static/x.js', '/_vercel/insights/script.js', '/issues/', ...readdirSync('public').map(f => `/${f}`).filter(f => f.includes('.'))].filter(p => !isAdminPath(p) && lostPage(p))).toEqual([])
  })
})

describe('signing up with no script', () => {
  const send = async (f: Record<string, string>) => { const { POST } = await import('@/app/api/subscribe/route'); const r = await POST(w.form('/api/subscribe', f)); return { status: r.status, ...w.where(r) } }
  it('lands on a page that says what happened', async () => {
    const ok = await send({ email: 'ada@example.com', frequency: 'daily' })
    expect([ok.status, ok.path, ok.q.get('state')]).toEqual([303, '/subscribe', 'done'])
    expect(await w.reader('ada@example.com')).toMatchObject({ frequency: 'daily', language: 'en' })
    expect((await send({ email: 'nope' })).q.get('state')).toBe('bad')
  })
  it('the Chinese page signs up for Chinese and stays Chinese', async () => {
    const r = await send({ email: 'li@example.com', page: 'zh' })
    expect([r.path, r.q.get('state')]).toEqual(['/zh/subscribe', 'done'])
    expect(await w.reader('li@example.com')).toMatchObject({ language: 'zh' })
  })
  it('never puts the address in the link', async () => { expect((await send({ email: 'ada@example.com' })).q.toString()).not.toContain('ada') })
})

describe('dashboard data', () => {
  it('a day has one draft: a second one is refused until the owner says to replace it', async () => {
    const { POST, GET } = await import('@/app/api/drafts/route')
    const a = await read(await POST(w.post('/x', { subject: 'One', bodyMarkdown: 'a', issueDate: DAY })))
    const two = { subject: 'Two', bodyMarkdown: 'b', issueDate: DAY }
    expect(await read(await POST(w.post('/x', two)))).toMatchObject({ status: 409, body: { code: 'taken', there: { id: a.body.id, subject: 'One' } } })
    expect((await read(await POST(w.post('/x', { ...two, replace: true })))).body.id).toBe(a.body.id)
    const list = await read(await GET())
    expect(list.body).toEqual([expect.objectContaining({ subject: 'Two', issueDate: DAY })])
    expect(list.body[0]).not.toHaveProperty('bodyMarkdown')
  })
  it('fixing a draft keeps its day and its preview', async () => {
    await w.readyIssue(DAY)
    const [d] = await w.sql<{ id: number }>("SELECT id FROM drafts WHERE language = 'en'")
    const { POST } = await import('@/app/api/drafts/route')
    const r = await read(await POST(w.post('/x', { id: d.id, subject: 'Fixed', bodyMarkdown: w.BODY, language: 'en' })))
    expect(r.body).toMatchObject({ subject: 'Fixed', issueDate: DAY }); expect(r.body.previewSentAt).toBeTruthy()
  })
  it('saving a deleted draft says so', async () => {
    const { POST } = await import('@/app/api/drafts/route')
    expect((await POST(w.post('/x', { id: 999, subject: 'x' }))).status).toBe(404)
    expect((await POST(w.post('/x', 'nonsense'))).status).toBe(400)
  })
  it('counts exactly who a send would reach', async () => {
    const add = (email: string, status: string, language: string, frequency: string) => w.sql('INSERT INTO subscribers (email, status, language, frequency) VALUES ($1,$2,$3,$4)', [email, status, language, frequency])
    await add('a@example.com', 'active', 'en', 'daily'); await add('b@example.com', 'active', 'en', 'weekly'); await add('c@example.com', 'active', 'zh', 'daily'); await add('d@example.com', 'unsubscribed', 'en', 'daily'); await add('e@example.com', 'active', 'en', 'both')
    const { GET } = await import('@/app/api/send/route')
    const n = async (q: string) => (await (await GET(get(`/api/send?${q}`))).json()).readers
    expect([await n('languages=en&frequencies=daily'), await n('languages=en&frequencies=daily,weekly'), await n('languages=zh&frequencies=daily')]).toEqual([2, 3, 1])
  })
  it('unsubscribing a reader keeps the record, and an import can’t put them back', async () => {
    await w.addReader('ada@example.com'); const [{ id }] = await w.sql<{ id: number }>('SELECT id FROM subscribers')
    const { PATCH } = await import('@/app/api/subscribers/[id]/route'), imp = await import('@/app/api/subscribers/import/route')
    const set = async (status: string) => (await PATCH(w.post('/x', { status }), { params: Promise.resolve({ id: String(id) }) })).status
    expect(await set('active')).toBe(400); expect(await set('unsubscribed')).toBe(200)
    await imp.POST(w.post('/x', { rows: [{ email: 'ada@example.com' }] }))
    expect(await w.reader('ada@example.com')).toMatchObject({ status: 'unsubscribed' })
  })
  it('search finds a reader and treats % as a plain character', async () => {
    await w.sql("INSERT INTO subscribers (email, name) VALUES ('ada@example.com', 'Ada'), ('bo_b@example.com', '100% Bob')")
    const { GET } = await import('@/app/api/subscribers/route')
    const find = async (q: string) => (await (await GET(get(`/api/subscribers?q=${encodeURIComponent(q)}`))).json())
    expect((await find('ADA')).subscribers.map((s: { email: string }) => s.email)).toEqual(['ada@example.com'])
    expect((await find('%')).total).toBe(1); expect((await find('_')).total).toBe(1); expect((await find("'")).total).toBe(0)
    expect((await find('ada')).byStatus).toEqual({ active: 2 })
  })
})

describe('who wrote it', () => {
  const save = async (o: object) => { const { POST } = await import('@/app/api/drafts/route'); return read(await POST(w.post('/x', o))) }
  const draft = async (language: string) => (await w.sql<Record<string, unknown>>('SELECT * FROM drafts WHERE language = $1', [language]))[0]

  it('an issue you write goes out under your name, on the site too', async () => {
    await w.sql("UPDATE sent_emails SET written_by = NULL")
    await put({ slug: 'old' })
    await put({ slug: 'mine', date: '2026-12-18' }); await w.sql("UPDATE sent_emails SET written_by = 'owner' WHERE slug = 'mine'")
    const { dailyIssues } = await import('@/lib/archive')
    expect((await dailyIssues()).map(i => [i.slug, i.writtenBy])).toEqual([['mine', 'owner'], ['old', 'ai']])
  })
  it('a new story sets the AI’s Chinese aside, the old story brings it back, and your own Chinese always counts', async () => {
    const { usable } = await import('@/lib/byline'), { draftFor } = await import('@/lib/drafts')
    const chinese = async () => usable(await draftFor(DAY, 'zh'), (await draftFor(DAY, 'en'))!.bodyMarkdown)?.subject ?? null
    const own = 'Rents fell in March. '.repeat(3) + 'Here is my street as an example. It has nine empty units.'
    const ai = { subject: 'AI', bodyMarkdown: w.BODY, issueDate: DAY, writtenBy: 'ai' }
    await save(ai); await save({ subject: '机', bodyMarkdown: w.BODY_ZH, issueDate: DAY, language: 'zh', writtenBy: 'ai' })
    await save({ ...ai, bodyMarkdown: w.BODY.replace('a quarter point', '0.25 points'), replace: true }); expect(await chinese()).toBe('机')
    await save({ ...ai, bodyMarkdown: own, writtenBy: 'owner', replace: true }); expect(await chinese()).toBeNull()
    await save({ ...ai, writtenBy: 'owner', replace: true }); expect(await chinese()).toBe('机')
    await save({ subject: '我的', bodyMarkdown: w.BODY_ZH, issueDate: DAY, language: 'zh', writtenBy: 'owner', replace: true })
    await save({ ...ai, bodyMarkdown: own, writtenBy: 'owner', replace: true }); expect(await chinese()).toBe('我的')
  })
  it('a late AI draft never replaces what you wrote', async () => {
    await save({ subject: 'Mine', bodyMarkdown: w.BODY, issueDate: DAY, writtenBy: 'owner' })
    vi.stubGlobal('fetch', async () => Response.json({ subject: 'AI', bodyMarkdown: w.BODY + w.BODY }))
    const { POST } = await import('@/app/api/cron/preview/route')
    const r = await read(await POST(new Request(`${w.BASE}/api/cron/preview?date=${DAY}`, { method: 'POST', headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })))
    vi.unstubAllGlobals()
    expect(r.body).toMatchObject({ skipped: true, reason: 'owner_wrote_it' })
    expect((await draft('en')).subject).toBe('Mine')
  })
})

describe('sending today by hand', () => {
  it('counts as today’s issue: both editions, the right readers, once', async () => {
    w.at('2026-12-22T15:00:00Z')
    await w.addReader('en@example.com', { frequency: 'daily' }); await w.addReader('zh@example.com', { frequency: 'daily', language: 'zh' })
    const drafts = await import('@/app/api/drafts/route'), { POST } = await import('@/app/api/send/route')
    await drafts.POST(w.post('/x', { subject: '利率', bodyMarkdown: w.BODY_ZH, language: 'zh', issueDate: '2026-12-22', writtenBy: 'owner' }))
    const body = { subject: 'Rates', bodyMarkdown: w.BODY, issueDate: '2026-12-22', writtenBy: 'owner' }
    expect((await read(await POST(w.post('/x', body)))).body).toMatchObject({ success: true, sent: 2 })
    expect((await read(await POST(w.post('/x', { ...body, bodyMarkdown: `${w.BODY}\n` })))).body).toMatchObject({ alreadySent: true })
    const changed = await read(await POST(w.post('/x', { ...body, bodyMarkdown: `${w.BODY} fixed` })))
    expect(changed).toMatchObject({ status: 409, body: { code: 'day_sent' } }); expect(changed.body.success).toBeUndefined()
    const mail = w.resend.mails.map(m => [m.to[0], m.subject])
    expect(mail.sort()).toEqual([['en@example.com', 'Rates'], ['zh@example.com', '利率']])
    expect(w.resend.mails.find(m => m.subject === 'Rates')!.html).toContain('Joseph Leung wrote this issue.')
    expect((await w.sql('SELECT issue_date, written_by, written_by_zh FROM sent_emails'))[0]).toEqual({ issue_date: '2026-12-22', written_by: 'owner', written_by_zh: 'owner' })
    expect((await read(await POST(w.post('/x', { ...body, issueDate: '2026-12-23' })))).status).toBe(400)
  })
})
