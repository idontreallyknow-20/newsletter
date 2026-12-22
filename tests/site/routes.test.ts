import { describe, expect, it, vi } from 'vitest'
import * as w from '../email/harness'

vi.mock('@/lib/db', async () => ({ db: (await import('../email/harness')).db }))
w.useEmailWorld()

const put = (o: { date?: string | null; slug?: string; status?: string; zh?: boolean; subject?: string }) => w.sql(
  'INSERT INTO sent_emails (subject, body_markdown, slug, issue_date, status, subject_zh, body_markdown_zh) VALUES ($1,$2,$3,$4,$5,$6,$7)',
  [o.subject ?? 'Rates "hold"', w.BODY, o.slug ?? 'rates', o.date === undefined ? '2026-12-17' : o.date, o.status ?? 'sent', o.zh ? '利率不变' : null, o.zh ? w.BODY_ZH : null])
const get = (path: string) => new Request(w.BASE + path)
const read = async (r: Response) => ({ status: r.status, body: await r.json() })

describe('what the public site may show', () => {
  it('only issues that went out on a date', async () => {
    await put({ slug: 'yes' }); await put({ slug: 'some-missed', date: '2026-12-16', status: 'partial' })
    await put({ slug: 'archived', date: '2026-12-15', status: 'archived' }); await put({ slug: 'failed', date: '2026-12-14', status: 'failed' })
    await put({ slug: 'sending', date: '2026-12-13', status: 'sending' }); await put({ slug: 'one-off', date: null })
    const { dailyIssues, dailyIssue } = await import('@/lib/archive')
    expect((await dailyIssues()).map(i => i.slug)).toEqual(['yes', 'some-missed'])
    for (const s of ['archived', 'failed', 'sending', 'one-off', "' OR 1=1 --"]) expect(await dailyIssue(s)).toBeNull()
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
  it('a dated draft replaces the one for that day, and never makes two', async () => {
    const { POST, GET } = await import('@/app/api/drafts/route')
    const a = await read(await POST(w.post('/x', { subject: 'One', bodyMarkdown: 'a', issueDate: '2026-12-23' })))
    const b = await read(await POST(w.post('/x', { subject: 'Two', bodyMarkdown: 'b', issueDate: '2026-12-23' })))
    expect(b.body.id).toBe(a.body.id)
    const list = await read(await GET())
    expect(list.body).toEqual([expect.objectContaining({ subject: 'Two', issueDate: '2026-12-23' })])
    expect(list.body[0]).not.toHaveProperty('bodyMarkdown')
  })
  it('fixing a draft keeps its day and its preview', async () => {
    await w.readyIssue('2026-12-23')
    const [d] = await w.sql<{ id: number }>("SELECT id FROM drafts WHERE language = 'en'")
    const { POST } = await import('@/app/api/drafts/route')
    const r = await read(await POST(w.post('/x', { id: d.id, subject: 'Fixed', bodyMarkdown: w.BODY, language: 'en' })))
    expect(r.body).toMatchObject({ subject: 'Fixed', issueDate: '2026-12-23' }); expect(r.body.previewSentAt).toBeTruthy()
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
  it('search finds a reader and treats % as a plain character', async () => {
    await w.sql("INSERT INTO subscribers (email, name) VALUES ('ada@example.com', 'Ada'), ('bo_b@example.com', '100% Bob')")
    const { GET } = await import('@/app/api/subscribers/route')
    const find = async (q: string) => (await (await GET(get(`/api/subscribers?q=${encodeURIComponent(q)}`))).json())
    expect((await find('ADA')).subscribers.map((s: { email: string }) => s.email)).toEqual(['ada@example.com'])
    expect((await find('%')).total).toBe(1); expect((await find('_')).total).toBe(1); expect((await find("'")).total).toBe(0)
    expect((await find('ada')).byStatus).toEqual({ active: 2 })
  })
})
