import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const json = async (r: Response) => ({ status: r.status, body: await r.json() })

describe('settings', () => {
  const save = async (b: unknown) => { const { POST } = await import('@/app/api/settings/route'); return json(await POST(w.post('/api/settings', b))) }
  const load = async () => { const { GET } = await import('@/app/api/settings/route'); return (await json(await GET())).body }
  it('saves what it knows, ignores what it does not, hides bookkeeping', async () => {
    expect((await save({ mailing_address: 'PO Box 1\nToronto', reply_to: 'Me <R@Example.com>', double_opt_in: true, 'migration:x': 'y', schema_version: 'zzz' })).status).toBe(200)
    expect(await load()).toEqual({ mailing_address: 'PO Box 1 Toronto', reply_to: 'r@example.com', double_opt_in: 'true' })
    expect(await w.sql(`SELECT 1 FROM settings WHERE key='migration:x'`)).toHaveLength(0)
  })
  it.each([[{ from_email: 'nope' }, 'from_email'], [{ schedule_frequency: 'hourly' }, 'schedule_frequency'], [{ double_opt_in: 'maybe' }, 'double_opt_in'], [{ from_name: ['x'] }, 'from_name']])('%o is refused by name and saves nothing', async (b, key) => {
    expect(await save({ mailing_address: 'PO Box 1', ...b })).toMatchObject({ status: 400, body: { key } }); expect(await load()).toEqual({})
  })
  it('the schedule answer lists what is missing', async () => {
    const { GET } = await import('@/app/api/schedule/route')
    const keys = async () => ((await json(await GET())).body.warnings as { key: string }[]).map(x => x.key)
    expect(await keys()).toEqual(expect.arrayContaining(['mailing_address', 'reply_to']))
    await save({ mailing_address: 'PO Box 1', reply_to: 'r@example.com' }); expect(await keys()).toEqual([])
  })
})

describe('login', () => {
  const login = async (body: unknown, ip = '203.0.113.9') => { const { POST } = await import('@/app/api/login/route'); return (await POST(w.post('/api/login', body, { 'x-forwarded-for': ip }))).status }
  it('five wrong guesses, then a wait, even on a fresh server and even with the right password', async () => {
    const seen = []; for (let i = 0; i < 5; i++) { seen.push(await login({ password: 'x' + i })); vi.resetModules() }
    expect(seen).toEqual([401, 401, 401, 401, 401]); expect(await login({ password: w.PASSWORD })).toBe(429); expect(await login({ password: w.PASSWORD }, '198.51.100.1')).toBe(200)
  })
  it('broken requests are a 401, not a crash', async () => { for (const b of ['{', '', '[]', { password: ['x'] }]) expect(await login(b, String(Math.random()))).toBe(401) })
})

describe('signing out', () => {
  const signIn = async () => { const { POST } = await import('@/app/api/login/route'); return (await POST(w.post('/api/login', { password: w.PASSWORD }, { 'x-forwarded-for': String(Math.random()) }))).headers.get('set-cookie')!.split(';')[0] }
  const code = async (path: string, cookie: string) => { const { middleware } = await import('@/middleware'), { NextRequest } = await import('next/server'); return (await middleware(new NextRequest(w.BASE + path, { headers: { cookie } }))).status }
  const signOut = async (cookie: string) => { const { POST } = await import('@/app/api/logout/route'), { NextRequest } = await import('next/server'); await POST(new NextRequest(`${w.BASE}/api/logout`, { method: 'POST', headers: { cookie } })) }
  it('ends the session for good, on every device, and signing in again works', async () => {
    const phone = await signIn(), laptop = await signIn(); expect([await code('/api/settings', phone), await code('/dashboard', laptop)]).toEqual([200, 200])
    await signOut(phone); expect([await code('/api/settings', phone), await code('/api/settings', laptop), await code('/dashboard', phone)]).toEqual([401, 401, 307])
    const again = await signIn(); expect(await code('/api/settings', again)).toBe(200)
    await signOut(phone); await signOut('nhq_session=x'); await signOut(''); expect(await code('/api/settings', again)).toBe(200) // only a session that still works can end one
  })
  it('a made-up cookie is out, and so is a real one under another password', async () => {
    const real = await signIn(); expect([await code('/api/settings', 'nhq_session=1.' + 'a'.repeat(64)), await code('/api/settings', real.replace('=1.', '=2.')), await code('/api/settings', 'nhq_session=')]).toEqual([401, 401, 401])
    process.env.DASHBOARD_PASSWORD = 'changed'; expect(await code('/api/settings', real)).toBe(401)
  })
  it('with the database down you are not sent to sign in: the page opens and its data says why', async () => {
    const real = await signIn(); w.breakDatabase()
    expect([await code('/dashboard', real), await code('/api/settings', real), await code('/dashboard', 'nhq_session=x')]).toEqual([200, 503, 307])
  })
})

describe('subscriber list', () => {
  const imp = async (b: unknown) => { const { POST } = await import('@/app/api/subscribers/import/route'); return json(await POST(w.post('/x', b))) }
  it('import marks where consent came from and never brings back someone who left', async () => {
    await w.addReader('gone@example.com', { status: 'unsubscribed' })
    expect((await imp({ rows: [{ email: 'New <new@example.com>', language: 'zh', frequency: 'daily' }, { email: 'gone@example.com' }, { email: 'bad' }, null, 5, { email: 'left@example.com', status: 'unsubscribed' }, { email: 'new@example.com' }] })).body).toEqual({ inserted: 2, skipped: 5, invalid: 4 })
    expect(await w.reader('new@example.com')).toMatchObject({ language: 'zh', frequency: 'daily', consent_source: 'import', status: 'active' })
    expect((await w.reader('gone@example.com')).status).toBe('unsubscribed'); expect((await w.reader('left@example.com')).status).toBe('unsubscribed')
  })
  it('one address on two rows: the stricter one counts, in either order', async () => {
    const { importRows } = await import('@/lib/import-rows'), pair = ['active', 'unsubscribed']
    for (const [i, statuses] of [pair, [...pair].reverse()].entries()) {
      await imp({ rows: importRows(statuses.map((status, n) => ({ email: n ? `R${i}@example.com` : `r${i}@example.com`, status }))) })
      expect((await w.reader(`r${i}@example.com`)).status).toBe('unsubscribed')
    }
  })
  it('says who will get mail before anything is saved', async () => {
    await w.addReader('Here@Example.com'); const rows = [{ email: 'a@example.com' }, { email: 'b@example.com', status: 'unsubscribed' }, { email: 'here@example.com' }, { email: 'bad' }]
    expect((await imp({ rows, check: true })).body).toEqual({ mail: 1, off: 1, here: 1, invalid: 1 }); expect(await w.sql(`SELECT 1 FROM subscribers`)).toHaveLength(1)
    expect((await imp({ rows })).body).toEqual({ inserted: 2, skipped: 2, invalid: 1 }); expect((await imp({ rows, check: true })).body).toEqual({ mail: 0, off: 0, here: 3, invalid: 1 })
  })
  it('import refuses nonsense', async () => { for (const b of [{}, { rows: 'x' }, { rows: [] }, '{']) expect((await imp(b)).status).toBe(400) })
  it('export has language, frequency and consent, and defuses formulas', async () => {
    await w.sql(`INSERT INTO subscribers (name, email, language, frequency) VALUES ('=HYPERLINK("x")', 'a@example.com', 'zh', 'daily')`)
    const { GET } = await import('@/app/api/subscribers/export/route')
    const csv = await (await GET()).text()
    expect(csv).toContain('language,frequency,created_at,consent_at'); expect(csv).toContain(`"'=HYPERLINK(""x"")","a@example.com","active","zh","daily"`)
  })
  it('adding by hand and paging survive bad input', async () => {
    const { GET, POST } = await import('@/app/api/subscribers/route')
    expect((await json(await POST(w.post('/x', { email: 'a@example.com', language: 'zh' })))).status).toBe(201)
    expect(await json(await POST(w.post('/x', { email: 'a@example.com' })))).toEqual({ status: 409, body: { error: 'They already get it' } })
    expect((await json(await POST(w.post('/x', '{')))).status).toBe(400)
    expect((await json(await GET(w.get('/x?limit=-5&offset=abc')))).body).toMatchObject({ total: 1, byStatus: { active: 1 } })
  })
})

describe('the database', () => {
  it('upgrades an old database in place, keeps every row, and fills in past Chinese editions', async () => {
    for (const t of ['deliveries', 'rate_limits', 'webhook_events', 'sent_emails', 'settings', 'drafts', 'subscribers']) await w.sql(`DROP TABLE ${t}`)
    await w.sql(`CREATE TABLE settings (key text PRIMARY KEY, value text)`)
    await w.sql(`CREATE TABLE subscribers (id serial PRIMARY KEY, name text, email text UNIQUE NOT NULL, status text NOT NULL DEFAULT 'active', created_at timestamp DEFAULT now() NOT NULL)`)
    await w.sql(`CREATE TABLE drafts (id serial PRIMARY KEY, subject text, preview_text text, body_markdown text, language text NOT NULL DEFAULT 'en', issue_date text, updated_at timestamp DEFAULT now() NOT NULL)`)
    await w.sql(`CREATE TABLE sent_emails (id serial PRIMARY KEY, subject text NOT NULL, preview_text text, body_html text, body_markdown text, issue_date text, sent_at timestamp DEFAULT now() NOT NULL, recipient_count integer, status text NOT NULL DEFAULT 'sent')`)
    await w.sql(`INSERT INTO subscribers (email) VALUES ('a@example.com')`)
    await w.sql(`INSERT INTO sent_emails (subject, body_markdown, issue_date) VALUES ('Old', 'x', '2026-07-01')`); await w.sql(`INSERT INTO drafts (subject, body_markdown, language, issue_date) VALUES ('旧', '正文', 'zh', '2026-07-01')`)
    vi.resetModules()
    const { ensureSchema } = await import('@/lib/ensure-schema'); await ensureSchema()
    expect(await w.reader('a@example.com')).toMatchObject({ status: 'active', consent_at: null })
    expect((await w.sql('SELECT * FROM sent_emails'))[0]).toMatchObject({ subject: 'Old', subject_zh: '旧', body_markdown_zh: '正文' })
  })
  it('the second start does one read', async () => {
    vi.resetModules()
    const { db } = await import('@/lib/db'); const real = (globalThis as { __emailDb?: { execute: (q: unknown) => unknown } }).__emailDb!; const spy = vi.spyOn(real, 'execute')
    void db; const { ensureSchema } = await import('@/lib/ensure-schema'); await ensureSchema(); expect(spy).toHaveBeenCalledTimes(1)
  })
})

it('the new public routes are open and the new private ones are not', async () => {
  const { middleware } = await import('@/middleware'); const { NextRequest } = await import('next/server')
  const code = async (p: string) => (await middleware(new NextRequest(w.BASE + p))).status
  for (const p of ['/api/confirm', '/api/webhooks/resend', '/api/unsubscribe', '/api/subscribe', '/unsubscribe', '/confirm', '/preferences']) expect([p, await code(p)]).toEqual([p, 200])
  for (const p of ['/api/deliveries', '/api/send', '/api/send/retry', '/api/subscribers', '/api/subscribers/export', '/api/settings', '/api/webhooks']) expect([p, await code(p)]).toEqual([p, 401])
})
