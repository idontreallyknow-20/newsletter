// The desk: what stops a send, what the owner is told, and what an import makes of a file.
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', NEXT = '2026-07-16' // a Wednesday
const run = (time: string, day = DAY) => { w.at(`${day}T${time}:00Z`); return w.runSend() }
const readers = () => w.resend.mails.filter(m => !m.to.includes('owner@example.com')).map(m => m.to[0])
const owner = () => w.resend.to('owner@example.com')
const generate = async (day = NEXT) => { w.at(`${day}T09:05:00Z`); const { GET } = await import('@/app/api/cron/generate/route'); return (await GET(w.cronGet('/api/cron/generate'))).json() }
const refused = { status: 403, body: { statusCode: 403, name: 'validation_error', message: 'The domain is not verified' } }
const skip = async (method: 'GET' | 'POST' = 'POST') => {
  const { signAction } = await import('@/lib/secret'), route = await import('@/app/api/skip/route'), q = { date: DAY, token: signAction(`skip:${DAY}`) }
  const res = await (method === 'GET' ? route.GET(w.get(`/api/skip?${new URLSearchParams(q)}`)) : route.POST(w.form('/api/skip', q)))
  return { status: res.status, text: (await res.text()).replace(/^[^]*<main>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') }
}
const dashboard = async (action: string) => { const { POST } = await import('@/app/api/preview/route'); const r = await POST(w.post('/x', { date: DAY, action })); return { status: r.status, body: await r.json() } }
const retry = async () => { const { POST } = await import('@/app/api/send/retry/route'); return (await POST(w.post('/x', { issueDate: DAY }))).json() }
/** The first batch arrives, the rest are refused for the quota. */
const half = async () => {
  await w.addReaders(300); await w.readyIssue(DAY, { zh: false })
  let n = 0; w.resend.plan = c => c.path.endsWith('/batch') && ++n > 1 ? { status: 429, body: { statusCode: 429, name: 'daily_quota_exceeded', message: 'quota' } } : null
  await run('11:05'); w.resend.plan = null
}

describe('1. a preview that never came', () => {
  const unseen = async () => { await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); await w.sql(`UPDATE drafts SET preview_sent_at = NULL, written_by = 'owner'`) }
  it('is mailed by the first run, which sends nothing, and the next run sends the issue', async () => {
    await unseen(); expect((await run('11:05')).body).toMatchObject({ skipped: true, reason: 'no_preview' })
    expect(readers()).toEqual([]); expect(owner().map(m => m.subject)).toEqual([`[Preview ${DAY}] Rates went up`, `[Daily Brief] Today's issue is on hold (${DAY})`])
    expect(owner()[1].text).toContain('The next run this morning sends it')
    await run('12:05'); expect(readers()).toHaveLength(3); await run('13:05'); expect(readers()).toHaveLength(3); expect(owner()).toHaveLength(2)
  })
  it('the owner can stop it between the two runs', async () => {
    await unseen(); await run('11:05'); await skip()
    for (const t of ['12:05', '13:05']) expect((await run(t)).body.reason).toBe('skipped')
    expect(readers()).toEqual([])
  })
  it('a run that comes a minute after the preview waits for the one after it', async () => {
    await unseen(); await run('11:59'); expect((await run('12:00')).body.reason).toBe('no_preview'); expect(readers()).toEqual([])
    await run('13:05'); expect(readers()).toHaveLength(3)
  })
  it('two runs at once don’t mail it either', async () => {
    await unseen(); w.at(`${DAY}T11:05:00Z`); await Promise.all([w.runSend(), w.runSend()]); expect(readers()).toEqual([])
  })
  it('in the last run it is not promised to go out, and the next morning says it was missed', async () => {
    await unseen(); await run('13:05')
    expect(owner()[0].text).toContain('will not go out on its own today'); expect(owner()[1].text).toMatch(/last run of the morning.*press Send now/)
    await generate(); expect(readers()).toEqual([]); expect(owner().filter(m => m.subject === `[Daily Brief] ${DAY} was missed`)).toHaveLength(1)
  })
  it('while Resend refuses it, every run tries again, the owner is told once, and the next morning says why', async () => {
    await unseen(); w.resend.plan = ({ mails }) => mails[0].subject.startsWith('[Preview') ? refused : null
    for (const t of ['11:05', '12:05', '13:05']) await run(t)
    expect(readers()).toEqual([]); expect(owner().map(m => m.subject)).toEqual([`[Daily Brief] Today's issue is on hold (${DAY})`])
    w.resend.plan = null; await generate(); expect(owner().find(m => m.subject.endsWith('was missed'))!.text).toContain('because your preview never reached you')
  })
  it('one that is missing after noon is held, and nothing is mailed as a preview', async () => {
    await unseen(); expect((await run('16:30')).body.reason).toBe('too_late'); expect(owner().map(m => m.subject)).toEqual([`[Daily Brief] Today's issue was held (${DAY})`])
  })
})

describe('2. a first run that reached nobody', () => {
  it.each([['ai_drafts', 'false', 'ai_off'], ['schedule_frequency', 'manual', 'manual'], ['schedule_frequency', 'weekly', 'not_send_day']])('asks again before the next one sends: %s %s', async (key, value, reason) => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.resend.plan = () => refused; await run('11:05'); w.resend.plan = null
    await w.setting(key, value); expect((await run('12:05')).body.reason).toBe(reason); expect(readers()).toEqual([])
  })
  it('new text nobody previewed gets its preview first', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.resend.plan = () => refused; await run('11:05'); w.resend.plan = null
    await w.sql(`UPDATE drafts SET subject = 'Another', body_markdown = body_markdown || ' More.', preview_sent_at = NULL`)
    expect((await run('12:05')).body.reason).toBe('no_preview'); expect(readers()).toEqual([]); expect(owner().some(m => m.subject === `[Preview ${DAY}] Another`)).toBe(true)
    await run('13:05'); expect(w.resend.to('r1@example.com').map(m => m.subject)).toEqual(['Another'])
  })
  it('once some have it, a changed schedule doesn’t keep it from the rest', async () => {
    await half(); await w.setting('ai_drafts', 'false'); await w.setting('schedule_frequency', 'manual'); await run('12:05')
    expect(readers()).toHaveLength(300); expect(new Set(readers()).size).toBe(300)
  })
})

describe('3. stopping an issue some readers have', () => {
  it('from the link: says how many have it, the later runs leave the rest, and a press still reaches them', async () => {
    await half(); expect((await skip('GET')).text).toContain('100 readers already have it. 200 readers don’t.')
    expect(await skip()).toMatchObject({ status: 200, text: expect.stringContaining('100 readers already have it. 200 readers don’t. Nothing more goes out on its own.') })
    for (const t of ['12:05', '13:05']) expect((await run(t)).body.reason).toBe('skipped')
    expect(readers()).toHaveLength(100)
    await generate(); expect(owner().filter(m => /was missed/.test(m.subject))).toEqual([])
    w.at(`${DAY}T13:30:00Z`); expect(await retry()).toMatchObject({ sentNow: 200, sent: 300 }); expect(new Set(readers()).size).toBe(300); expect(readers()).toHaveLength(300)
  })
  it('from the dashboard too, and it can be put back on', async () => {
    await half(); expect(await dashboard('skip')).toMatchObject({ status: 200, body: { stopped: expect.stringContaining('100 readers already have it') } })
    expect((await run('12:05')).body.reason).toBe('skipped'); expect((await dashboard('unskip')).status).toBe(200)
    await run('13:05'); expect(readers()).toHaveLength(300)
    expect((await dashboard('skip')).status).toBe(409); expect((await skip()).status).toBe(409)
  })
  it('while a run is on it: the batch that left arrives, the next one doesn’t', async () => {
    await w.addReaders(300); await w.readyIssue(DAY, { zh: false }); let n = 0, page: ReturnType<typeof skip> | undefined
    const { clock } = await import('@/lib/clock'); clock.sleep = async () => { page = skip(); await page }
    w.resend.plan = c => c.path.endsWith('/batch') && ++n === 2 ? { status: 429, body: { statusCode: 429, name: 'rate_limit_exceeded', message: 'slow down' } } : null
    expect((await run('11:05')).body).toMatchObject({ reason: 'skipped', sent: 200, missed: 100 }); expect(readers()).toHaveLength(200)
    expect((await page!).text).toMatch(/100 readers already have it.*one more batch may still arrive/)
    expect(owner()).toEqual([]) // you know, you pressed it
    expect((await run('12:05')).body.reason).toBe('skipped'); expect(readers()).toHaveLength(200)
  })
  it('Today says it was stopped, not that the next run tries again', async () => {
    const { morning } = await import('@/lib/morning'), item = { issueDate: DAY, sent: true, skipped: true } as never
    const m = morning({ now: new Date(`${DAY}T11:30:00Z`), settings: { autosend_enabled: 'true', schedule_frequency: 'daily' }, items: [item], latest: { issueDate: DAY, status: 'partial', sentAt: null } })
    expect([m.title, m.line]).toEqual(['Stopped partway', expect.not.stringContaining('next run')])
  })
})

it.each([['https://dailybriefhq.com', 'https://www.dailybriefhq.com'], ['https://dailybriefhq.com/', 'https://www.dailybriefhq.com'], ['', 'https://www.dailybriefhq.com'], ['https://dailybriefhq.com.example.org', 'https://dailybriefhq.com.example.org']])('4. no link points at the address that redirects: %s', async (set, base) => {
  process.env.NEXT_PUBLIC_BASE_URL = set; await w.addReaders(1); await w.readyIssue(DAY, { zh: false }); await run('11:05')
  const [mail] = w.resend.to('r1@example.com')
  expect(mail.headers!['List-Unsubscribe']).toContain(`<${base}/api/unsubscribe?`); expect(mail.html).toContain(`${base}/issues/`); expect(mail.html + mail.text).not.toContain('//dailybriefhq.com/')
})

it('4, 5. the docs name the address that answers, and no dry run that mails everyone', async () => {
  const { readFileSync } = await import('node:fs'), docs = ['docs/operations.md', 'docs/routine-prompt.md'].map(f => readFileSync(f, 'utf8')).join('\n')
  expect(docs.match(/(?<!www\.|@)dailybriefhq\.com/g)).toBeNull(); expect(docs).not.toMatch(/dry run/i); expect(docs).not.toMatch(/curl[^\n]*cron\/send/)
})

it('6. a dash becomes a comma only where it is one', async () => {
  const { normalizeQueued } = await import('@/lib/queue'), pad = '\n\n' + 'pad '.repeat(80)
  const text = 'Rates of 2.5–2.75% in 2025–26, Monday–Friday. It rose — again – and 3—4 fell. 央行加息——这是今年第一次。 [x](https://e.ca/a–b_(c—d)) and https://e.ca/e—f'
  const right = 'Rates of 2.5–2.75% in 2025–26, Monday–Friday. It rose, again, and 3–4 fell. 央行加息——这是今年第一次。 [x](https://e.ca/a–b_(c—d)) and https://e.ca/e—f'
  expect(normalizeQueued({ subject: 's', bodyMarkdown: text + pad })!.bodyMarkdown.split('\n')[0]).toBe(right)
  await w.setting('schedule_frequency', 'daily'); w.at(`${DAY}T02:00:00Z`)
  const { POST } = await import('@/app/api/drafts/queue/route'), put = (body: object) => POST(w.post('/x', { issueDate: DAY, subject: 's', ...body }, { authorization: `Bearer ${w.CRON}` }))
  await put({ bodyMarkdown: text + pad }); await put({ language: 'zh', bodyMarkdown: 'GDP——AI。' + w.BODY_ZH + w.BODY_ZH })
  const rows = await w.sql<{ body_markdown: string }>(`SELECT body_markdown FROM drafts ORDER BY language`)
  expect(rows[0].body_markdown.split('\n')[0]).toBe(right); expect(rows[1].body_markdown).toContain('GDP——AI。')
})

describe('7, 14. a list from somewhere else', () => {
  const open = async (file: string | Uint8Array) => (await import('@/lib/import-rows')).openSheet(typeof file === 'string' ? new TextEncoder().encode(file) : file)
  const status = async (column: string, value: string) => (await open(`email,${column}\na@example.com,"${value}"\n`)).rows[0].status
  it('a word nobody knows in a consent column keeps someone off, and the check says so', async () => {
    const s = await open('email,Subscribed\na@example.com,Left\nb@example.com,yes\n')
    expect(s.rows.map(r => r.status)).toEqual(['archived', 'active']); expect(s.problems).toEqual([expect.stringMatching(/“Left” under “Subscribed”.*no mail/)])
    expect(await status('Consent', 'Gone fishing')).toBe('archived'); expect(await status('Opted in', 'left 2024-01-02')).toBe('archived')
  })
  it('a yes, a date or a pace is not such a word', async () => {
    for (const [column, value] of [['Consent', 'Express'], ['Consent', 'Yes, by phone'], ['OPTIN_TIME', '2024-01-01 10:00:00'], ['OPTIN_IP', '203.0.113.9'], ['Subscribed', 'Jan 5, 2024'], ['Subscribed', '2024年5月1日'], ['Email frequency', 'Every morning'], ['Subscription', 'Free'], ['Opt-in form', 'Homepage'], ['订阅', '已同意']]) expect([column, value, await status(column, value)]).toEqual([column, value, 'active'])
  })
  it('a file from Excel on Chinese Windows', async () => {
    const hex = 'd7b4ccac0d0a612e61406578616d706c652e636f6d2cd2d1cdcbb6a90d0a622e62406578616d706c652e636f6d2cd5fdb3a30d0a' // 状态, 已退订, 正常
    const s = await open(new Uint8Array(Buffer.concat([Buffer.from('email,'), Buffer.from(hex, 'hex')])))
    expect(s.rows.map(r => [r.email, r.status])).toEqual([['a.a@example.com', 'unsubscribed'], ['b.b@example.com', 'active']])
  })
  it('and one from Western Windows keeps its accents', async () => {
    const s = await open(new Uint8Array(Buffer.from('email,name\na@example.com,René Müller\nb@example.com,Zoë Élodie Créée\n', 'latin1'))); expect(s.rows.map(r => r.name)).toEqual(['René Müller', 'Zoë Élodie Créée'])
    expect((await open(new Uint8Array(Buffer.from('email,name\na@example.com,Renée Müller\n', 'latin1')))).rows[0].name).toBe('Renée Müller')
  })
  it('an address Mailchimp cleaned bounced', async () => {
    const s = await open('Email Address,First Name,OPTIN_TIME,CLEAN_TIME,CLEAN_CAMPAIGN_TITLE,CLEAN_CAMPAIGN_ID\na@example.com,A,2024-01-01 10:00:00,2024-05-01 10:00:00,May,99\nb@example.com,B,2024-01-01 10:00:00,,,\n')
    expect(s.rows.map(r => r.status)).toEqual(['bounced', 'active'])
  })
  it('on Substack, not paying is not leaving', async () => {
    const s = await open('email,active_subscription,expiry,plan,email_disabled\nfree@example.com,false,,other,false\npaid@example.com,true,2027-01-01,yearly,false\noff@example.com,false,,other,true\n')
    expect(s.rows.map(r => r.status)).toEqual(['active', 'active', 'unsubscribed'])
  })
})

it('8. a stop pressed while the job translates holds the issue', async () => {
  await w.addReaders(3); await w.addReader('zh@example.com', { language: 'zh' }); await w.readyIssue(DAY, { zh: false }); process.env.ANTHROPIC_API_KEY = 'x'
  vi.doMock('@/lib/translate', () => ({ translateIssue: async () => { expect((await skip()).text).toContain('Nothing goes out'); return { subject: '加息', previewText: '', bodyMarkdown: w.BODY_ZH } } }))
  const { body } = await run('11:05'); vi.doUnmock('@/lib/translate')
  expect(body.reason).toBe('skipped'); expect(readers()).toEqual([]); expect(await w.sql(`SELECT id FROM sent_emails`)).toEqual([])
})

describe('9. words saved before anyone kept track of the author', () => {
  const nothing = async () => { await w.setting('autosend_enabled', 'true'); await w.setting('schedule_frequency', 'daily'); await generate(DAY); return owner()[0].text }
  it('are named when nothing is queued', async () => {
    await w.sql(`INSERT INTO drafts (subject, body_markdown, language) VALUES ('My evening piece', $1, 'en')`, [w.BODY]); expect(await nothing()).toContain('"My evening piece"')
  })
  it('unless they went out already, or are an AI draft', async () => {
    await w.sql(`INSERT INTO drafts (subject, body_markdown, language) VALUES ('Old one', $1, 'en')`, [w.BODY]); await w.sql(`INSERT INTO drafts (subject, body_markdown, language, written_by) VALUES ('Machine', 'Text.', 'en', 'ai')`)
    await w.sql(`INSERT INTO sent_emails (subject, body_markdown, status, sent_at) VALUES ('Old one', $1, 'sent', '2026-06-01')`, [w.BODY]); expect(await nothing()).not.toContain('saved draft with no date')
  })
})

it('10. the rollback steps drop the index an older version trips over, by its real name', async () => {
  const { readFileSync } = await import('node:fs'), drop = /DROP INDEX IF EXISTS \w+;/.exec(readFileSync('docs/operations.md', 'utf8'))![0]
  const twice = () => w.sql(`INSERT INTO drafts (language, issue_date) VALUES ('en', '2027-01-05'), ('en', '2027-01-05')`)
  await expect(twice()).rejects.toThrow(/drafts_day_uq/); await w.sql(drop); await twice()
})

it.each([[true, 'brief@example.com'], [false, 'onboarding@resend.dev']])('11. setup leaves FROM_EMAIL alone when it is set: %s', async (set, from) => {
  if (!set) delete process.env.FROM_EMAIL
  vi.doMock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) })); vi.doMock('@/lib/session', () => ({ checkSession: async () => 'in', COOKIE: 'c' })); vi.resetModules()
  const { GET } = await import('@/app/api/setup/route'), { loadSettings, senderFrom } = await import('@/lib/cron')
  expect(await (await GET()).json()).toMatchObject({ ok: true }); vi.doUnmock('next/headers'); vi.doUnmock('@/lib/session')
  expect(senderFrom(await loadSettings()).fromEmail).toBe(from)
})

describe('12. a database that fails halfway', () => {
  it('the mail says who has it, and holds no statement and no address', async () => {
    await w.addReaders(2); await w.readyIssue(DAY, { zh: false }); await w.sql(`ALTER TABLE deliveries ADD CONSTRAINT nope CHECK (status <> 'sent')`)
    const { body } = await run('11:05'), [mail] = owner()
    expect(readers()).toHaveLength(2); expect(mail.text).toContain('2 may have it'); expect(mail.text).not.toContain('did not go out')
    for (const text of [JSON.stringify(body), mail.text!, JSON.stringify(await w.sql(`SELECT * FROM send_log`))]) expect(text).not.toMatch(/UPDATE|params|r1@example/)
    expect(mail.text).toContain('violates check constraint')
  })
  it('a sign-up that fails leaves no address in the server’s log', async () => {
    await w.sql(`ALTER TABLE subscribers ADD CONSTRAINT nope CHECK (email <> 'secret.person@example.com')`)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {}); await w.subscribe({ email: 'secret.person@example.com' })
    expect(log.mock.calls.length).toBeGreaterThan(0); expect(JSON.stringify(log.mock.calls)).not.toMatch(/secret|INSERT/i)
  })
  it('nor does one Resend refuses by name', async () => {
    const { errorMessage } = await import('@/lib/errors'); expect(errorMessage(new Error('Invalid `to` field: <Ada.B+x@example.co.uk>.'))).toBe('Invalid `to` field: <[address]>.')
  })
})

it('13. an issue nobody was mailed is told to the owner', async () => {
  await w.addReader('w@example.com', { frequency: 'weekly' }); await w.readyIssue(DAY, { zh: false }); await run('11:05'); await run('12:05')
  expect(owner().map(m => m.subject)).toEqual([`[Daily Brief] Nobody was mailed for ${DAY}`]); expect((await w.sql(`SELECT status FROM send_log WHERE job = 'send'`))[0]).toEqual({ status: 'error' })
})

it('15. taking every issue off the site leaves today’s, which reached nobody yet, to the next run', async () => {
  await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.resend.plan = () => refused; await run('11:05'); w.resend.plan = null
  const { POST } = await import('@/app/api/history/archive-all/route'); expect(await (await POST()).json()).toMatchObject({ archived: 0 })
  await run('12:05'); expect(readers()).toHaveLength(3)
})

describe('16. stopping the day weekly readers get theirs', () => {
  it('says they get nothing until a week later, which is what happens', async () => {
    await w.addReader('w@example.com', { frequency: 'weekly' }); await w.setting('schedule_day', '3'); await w.readyIssue(DAY); w.at(`${DAY}T10:00:00Z`)
    expect((await skip()).text).toContain('They get nothing until Wednesday, July 22, 2026'); expect((await dashboard('skip')).body.stopped).toContain('weekly readers')
    for (const d of [DAY, NEXT, '2026-07-17', '2026-07-20', '2026-07-21']) { if (d !== DAY) await w.readyIssue(d, { zh: false, body: w.BODY + d }); await run('11:05', d) }
    expect(readers()).toEqual([]); await w.readyIssue('2026-07-22', { zh: false, body: w.BODY + 'x' }); await run('11:05', '2026-07-22'); expect(readers()).toEqual(['w@example.com'])
  })
  it('and nothing about them on another day, or when there are none', async () => {
    await w.readyIssue(DAY); await w.setting('schedule_day', '3'); w.at(`${DAY}T10:00:00Z`); expect((await skip()).text).not.toContain('weekly')
    await w.addReader('w@example.com', { frequency: 'weekly' }); await w.setting('schedule_day', '4'); expect((await skip()).text).not.toContain('weekly')
  })
})

it('18. a long subject is never cut through an emoji', async () => {
  await w.addReaders(1); await w.readyIssue(DAY, { zh: false, subject: 'a'.repeat(249) + '🚀' }); await run('11:05')
  expect(w.resend.to('r1@example.com')[0].subject).toBe('a'.repeat(249))
})
