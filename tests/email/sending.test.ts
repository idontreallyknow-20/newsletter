import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15'
const seven = () => w.at(`${DAY}T11:05:00Z`), eight = () => w.at(`${DAY}T12:05:00Z`), nine = () => w.at(`${DAY}T13:05:00Z`)
const readersMail = () => w.resend.mails.filter(m => !m.to.includes('owner@example.com'))
const ownerMail = () => w.resend.to('owner@example.com')
const got = () => readersMail().map(m => m.to[0])
const once = (n: number) => { expect(got()).toHaveLength(n); expect(new Set(got()).size).toBe(n) }
const issue = async () => (await w.sql<{ id: number; status: string; recipient_count: number; slug: string; subject_zh: string; body_markdown_zh: string; lock_until: unknown }>(`SELECT * FROM sent_emails ORDER BY id DESC LIMIT 1`))[0]
const error = (status: number, name: string, message = name, headers?: Record<string, string>) => ({ status, body: { statusCode: status, name, message }, headers })
const retry = async (body: unknown) => { const { POST } = await import('@/app/api/send/retry/route'); const r = await POST(w.post('/api/send/retry', body)); return { status: r.status, body: await r.json() } }
const compose = async (body: unknown) => { const { POST } = await import('@/app/api/send/route'); const r = await POST(w.post('/api/send', body)); return { status: r.status, body: await r.json() } }
const generate = async () => { const { GET } = await import('@/app/api/cron/generate/route'); const r = await GET(w.cronGet('/api/cron/generate')); return { status: r.status, body: await r.json() } }

describe('list sizes', () => {
  it.each([[0, 0], [1, 1], [99, 1], [100, 1], [101, 2], [250, 3]])('%i readers, %i requests', async (n, requests) => {
    if (n) await w.addReaders(n)
    await w.readyIssue(DAY, { zh: false }); seven()
    expect((await w.runSend()).status).toBe(200)
    once(n)
    expect(w.resend.calls.filter(c => c.path.endsWith('/batch'))).toHaveLength(requests)
    expect(await issue()).toMatchObject({ status: 'sent', recipient_count: n, lock_until: null })
    expect(w.resend.calls.every(c => c.path !== '/emails/batch' || c.key)).toBe(true)
  })
})

describe('the provider has a bad morning', () => {
  it('429 with retry-after is waited out', async () => {
    await w.addReaders(3); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ n }) => n <= 2 ? error(429, 'rate_limit_exceeded', 'slow down', { 'retry-after': '1' }) : null
    await w.runSend(); once(3); expect((await issue()).status).toBe('sent')
  })
  it('the answer is lost after Resend accepted the batch: retried with the same key, nobody gets two', async () => {
    await w.addReaders(120); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ n }) => n === 1 ? 'lost-reply' : null
    await w.runSend(); once(120)
    const keys = w.resend.calls.map(c => c.key); expect(keys[0]).toBe(keys[1]); expect(keys[2]).not.toBe(keys[1])
  })
  it('every answer is lost all morning: later runs repeat the same request, and nobody gets two', async () => {
    await w.addReaders(5); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ path }) => path.endsWith('/batch') ? 'lost-reply' : null
    await w.runSend(); expect(['failed', 'partial']).toContain((await issue()).status)
    w.resend.plan = null; eight(); await w.runSend(); once(5); expect((await issue()).status).toBe('sent')
  })
  it('the settings change between the lost answer and the retry: Resend says it has the key, so they count as sent', async () => {
    await w.addReaders(5); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ path }) => path.endsWith('/batch') ? 'lost-reply' : null
    await w.runSend(); w.resend.plan = null
    await w.setting('mailing_address', 'PO Box 9'); eight(); await w.runSend()
    once(5); expect(await issue()).toMatchObject({ status: 'sent', recipient_count: 5 })
  })
  it('a day later an unanswered batch is never repeated on its own, and is reported as unknown', async () => {
    await w.addReaders(5); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ path }) => path.endsWith('/batch') ? 'network' : null
    await w.runSend(); w.resend.plan = null
    w.at('2026-07-16T15:00:00Z')
    expect((await retry({ issueDate: DAY })).body).toMatchObject({ sentNow: 0, unknown: 5, missed: 0 })
    once(0)
  })
  it('one bad address does not stop the other 99', async () => {
    await w.addReaders(100); await w.readyIssue(DAY); seven()
    w.resend.rejectAddresses.add('r7@example.com')
    await w.runSend(); once(99)
    const [row] = await w.sql(`SELECT status, error, retryable FROM deliveries WHERE email='r7@example.com'`)
    expect(row).toMatchObject({ status: 'failed', retryable: false, error: expect.stringContaining('Invalid') })
    const calls = w.resend.calls.length; eight(); await w.runSend()
    expect(w.resend.calls.slice(calls).filter(c => c.path.endsWith('/batch'))).toHaveLength(0) // not tried again by itself
  })
  it('out of quota: stops at once instead of hammering, and tomorrow’s quota is not needed to know who missed it', async () => {
    await w.addReaders(250); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ n, path }) => path.endsWith('/batch') && n > 1 ? error(429, 'daily_quota_exceeded') : null
    await w.runSend(); once(100)
    expect(w.resend.calls.filter(c => c.path.endsWith('/batch'))).toHaveLength(2)
    expect(await issue()).toMatchObject({ status: 'partial', recipient_count: 100 })
    w.resend.plan = null
    expect((await retry({ issueDate: DAY })).body).toMatchObject({ success: true, sentNow: 150, sent: 250, missed: 0 })
    once(250)
  })
  it('an unverified domain fails loudly: 500, a log line, and nothing marked sent', async () => {
    await w.addReaders(3); await w.readyIssue(DAY); seven()
    w.resend.plan = () => error(403, 'validation_error', 'The example.com domain is not verified')
    const r = await w.runSend(); expect(r.status).toBe(500); expect(r.body).toMatchObject({ sent: 0, missed: 3 })
    expect((await issue()).status).toBe('failed')
    expect((await w.sql<{ detail: string }>(`SELECT detail FROM send_log WHERE status='error'`))[0].detail).toContain('not verified')
  })
  it('no API key: fails, and works once the key is back', async () => {
    await w.addReaders(3); await w.readyIssue(DAY); seven()
    delete process.env.RESEND_API_KEY
    expect((await w.runSend()).status).toBe(500)
    process.env.RESEND_API_KEY = 're_test'; eight(); await w.runSend(); once(3)
  })
})

describe('crash halfway', () => {
  it('the server dies after the first batch: the next run finishes, once each', async () => {
    await w.addReaders(250); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ n }) => { if (n === 2) { w.breakDatabase() } return null }
    const real = (globalThis as { __emailDb?: unknown }).__emailDb
    expect((await w.runSend()).status).toBe(500) // the second batch was accepted, but never written down
    expect(got()).toHaveLength(200)
    ;(globalThis as { __emailDb?: unknown }).__emailDb = real
    w.resend.plan = null; eight(); await w.runSend()
    once(250); expect(await issue()).toMatchObject({ status: 'sent', recipient_count: 250 })
  })
  it('a second run while the first is still going leaves it alone', async () => {
    await w.addReaders(3); await w.readyIssue(DAY); seven()
    const [a, b] = await Promise.all([w.runSend(), w.runSend()])
    expect([a.body, b.body].filter(x => x.ok)).toHaveLength(1); once(3)
  })
})

describe('who gets it', () => {
  it('someone who leaves between two batches does not get it', async () => {
    await w.addReaders(150); await w.readyIssue(DAY); seven()
    let left: Promise<unknown> | undefined
    w.resend.plan = ({ n }) => { if (n === 1) left = w.sql(`UPDATE subscribers SET status='unsubscribed' WHERE email='r140@example.com'`); return null }
    await w.runSend(); await left
    once(149); expect(got()).not.toContain('r140@example.com')
    expect(await issue()).toMatchObject({ status: 'sent', recipient_count: 149 })
  })
  it('only active readers, and weekly readers only on their day', async () => {
    for (const status of ['pending', 'unsubscribed', 'archived', 'bounced', 'complained']) await w.addReader(`${status}@example.com`, { status })
    await w.addReader('daily@example.com'); await w.addReader('both@example.com', { frequency: 'both' }); await w.addReader('weekly@example.com', { frequency: 'weekly' })
    await w.readyIssue(DAY); seven(); await w.runSend() // a Wednesday
    expect(got().sort()).toEqual(['both@example.com', 'daily@example.com'])
    w.resend.mails = []; await w.readyIssue('2026-07-20', { subject: 'Monday', body: w.BODY + ' Monday.' }); w.at('2026-07-20T11:05:00Z'); await w.runSend()
    expect(got().sort()).toEqual(['both@example.com', 'daily@example.com', 'weekly@example.com'])
  })
  it('each language gets its own edition, and the Chinese one is kept for the site', async () => {
    await w.addReader('en@example.com'); await w.addReader('zh@example.com', { language: 'zh' })
    await w.readyIssue(DAY); seven(); await w.runSend()
    expect(w.resend.to('zh@example.com')[0]).toMatchObject({ subject: '加息了', html: expect.stringContaining('/zh/issues/rates-went-up') })
    expect(w.resend.to('en@example.com')[0].subject).toBe('Rates went up')
    expect(await issue()).toMatchObject({ subject_zh: '加息了', body_markdown_zh: w.BODY_ZH, slug: 'rates-went-up' })
  })
  it('with no Chinese edition, Chinese readers get the English text with a note that says so', async () => {
    await w.addReader('zh@example.com', { language: 'zh' }); await w.readyIssue(DAY, { zh: false }); seven(); await w.runSend()
    const [m] = w.resend.to('zh@example.com')
    expect(m.html).toContain('这一期没有中文版'); expect(m.html).toContain('退订'); expect(m.html).toContain('policy rate')
    expect(new URL(w.linkIn(m.html, '/issues/rates-went-up')).pathname).toBe('/issues/rates-went-up')
  })
})

describe('things that hold the send', () => {
  const off: [string, string, string][] = [
    ['autosend off', `UPDATE settings SET value='false' WHERE key='autosend_enabled'`, 'autosend_off'],
    ['preview never arrived', `UPDATE drafts SET preview_sent_at=NULL`, 'no_preview'],
    ['skipped', `UPDATE drafts SET skipped_at=now()`, 'skipped'],
    ['empty draft', `UPDATE drafts SET body_markdown=''`, 'no_draft'],
    ['no draft', `DELETE FROM drafts`, 'no_draft'],
  ]
  it.each(off)('%s', async (_n, change, reason) => {
    await w.addReaders(2); await w.readyIssue(DAY); await w.sql(change); seven()
    expect((await w.runSend()).body).toMatchObject({ skipped: true, reason }); once(0)
  })
  it('switching autosend off also stops the later runs from finishing a partial send', async () => {
    await w.addReaders(150); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ n, path }) => path.endsWith('/batch') && n > 1 ? error(422, 'validation_error') : null
    await w.runSend(); w.resend.plan = null; await w.setting('autosend_enabled', 'false'); eight()
    expect((await w.runSend()).body.reason).toBe('autosend_off'); once(100)
  })
  it('without the cron secret nothing runs', async () => {
    const { GET } = await import('@/app/api/cron/send/route')
    expect((await GET(w.get('/api/cron/send'))).status).toBe(401)
    delete process.env.CRON_SECRET
    expect((await GET(w.get('/api/cron/send', { authorization: 'Bearer undefined' }))).status).toBe(401)
  })
})

describe('the clock', () => {
  it('all three runs in a day send once', async () => {
    await w.addReaders(2); await w.readyIssue(DAY)
    for (const go of [seven, eight, nine]) { go(); await w.runSend() }
    once(2)
  })
  it('in winter the 6 AM run waits', async () => {
    await w.addReaders(2); await w.readyIssue('2027-01-15'); w.at('2027-01-15T11:59:00Z')
    expect((await w.runSend()).body.reason).toBe('too_early'); once(0)
  })
  it('the first two runs never happen: the third sends', async () => {
    await w.addReaders(2); await w.readyIssue(DAY); nine(); await w.runSend(); once(2)
  })
  it('a run after noon holds the issue and tells the owner', async () => {
    await w.addReaders(2); await w.readyIssue(DAY); w.at(`${DAY}T16:30:00Z`)
    expect((await w.runSend()).body.reason).toBe('too_late'); once(0)
    expect(ownerMail()[0].subject).toContain('held')
  })
  it('no run at all: the owner hears once the next morning, and yesterday’s issue never goes out', async () => {
    await w.addReaders(2); await w.readyIssue(DAY)
    w.at('2026-07-16T09:05:00Z'); await generate(); await generate()
    expect(ownerMail().filter(m => m.subject.includes(`${DAY} was missed`))).toHaveLength(1)
    w.at('2026-07-16T11:05:00Z'); await w.runSend(); once(0)
  })
  it('a skipped or sent day is not reported as missed', async () => {
    await w.addReaders(1); await w.readyIssue(DAY); seven(); await w.runSend()
    w.at('2026-07-16T09:05:00Z'); await generate()
    expect(ownerMail().filter(m => m.subject.includes('was missed'))).toHaveLength(0)
  })
})

describe('resend to those who missed it', () => {
  it('reaches only them, and not people who left or joined since', async () => {
    await w.addReaders(150); await w.readyIssue(DAY); seven()
    w.resend.plan = ({ n, path }) => path.endsWith('/batch') && n > 1 ? error(422, 'validation_error') : null
    await w.runSend(); w.resend.plan = null
    await w.sql(`UPDATE subscribers SET status='unsubscribed' WHERE email='r150@example.com'`); await w.addReader('late@example.com')
    expect((await retry({ id: (await issue()).id })).body).toMatchObject({ success: true, sentNow: 49, skipped: 1 })
    once(149); expect(got()).not.toContain('late@example.com')
    expect((await retry({ issueDate: DAY })).body).toMatchObject({ sentNow: 0, missed: 0 }); once(149)
  })
  it('says no to an unknown date, a bad request, and an issue from before deliveries were recorded', async () => {
    expect((await retry({ issueDate: '2020-01-01' })).status).toBe(404)
    expect((await retry({ issueDate: 'yesterday' })).status).toBe(400)
    await w.sql(`INSERT INTO sent_emails (subject, issue_date, status, recipient_count) VALUES ('Old', '2026-07-01', 'partial', 21)`)
    expect((await retry({ issueDate: '2026-07-01' })).status).toBe(409)
    expect(await issue()).toMatchObject({ status: 'partial', recipient_count: 21 })
  })
  it('the deliveries endpoint lists who missed it', async () => {
    await w.addReaders(2); await w.readyIssue(DAY); w.resend.rejectAddresses.add('r2@example.com'); seven(); await w.runSend()
    const { GET } = await import('@/app/api/deliveries/route')
    expect(await (await GET(w.get(`/api/deliveries?issueDate=${DAY}`))).json()).toMatchObject({ status: 'partial', counts: { sent: 1, failed: 1 }, missed: [{ email: 'r2@example.com' }] })
  })
})

describe('Send now', () => {
  const now = async () => { const [d] = await w.sql<{ id: number }>(`SELECT id FROM drafts WHERE language='en'`); return compose({ draftId: d.id }) }
  it('a whole batch refused: once the cause is fixed the next run reaches them, and so does Send now', async () => {
    for (const how of ['run', 'button']) {
      await w.sql(`TRUNCATE drafts, sent_emails, deliveries, subscribers`); w.resend.reset()
      await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); seven()
      w.resend.plan = ({ path }) => path.endsWith('/batch') ? error(422, 'invalid_from_address') : null
      await w.runSend(); w.resend.plan = null
      if (how === 'run') { eight(); await w.runSend() } else expect((await now()).body).toMatchObject({ success: true, sent: 3 })
      once(3)
    }
  })
  it('says why nothing went out', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); seven(); w.resend.plan = ({ path }) => path.endsWith('/batch') ? 'network' : null
    await w.runSend(); w.resend.plan = null; await w.sql(`UPDATE deliveries SET batch_at = batch_at - interval '1 day'`); await now()
    expect((await now()).body.error).toMatch(/^Nothing was sent\. .*3 may have it already/)
  })
  it('on a stopped day: the stop is over, and the later runs finish what it started', async () => {
    await w.addReaders(150); await w.readyIssue(DAY, { zh: false }); await w.sql(`UPDATE drafts SET skipped_at = now()`); w.at(`${DAY}T10:30:00Z`)
    let n = 0; w.resend.plan = ({ path }) => path.endsWith('/batch') && n++ ? error(429, 'daily_quota_exceeded') : null
    await now(); w.resend.plan = null
    for (const go of [seven, eight, nine]) { go(); await w.runSend() }
    once(150)
  })
  it('a run that is mailing the old text right now is not handed a new one', async () => {
    await w.addReaders(1); await w.readyIssue(DAY, { zh: false }); seven(); w.resend.plan = () => error(403, 'x'); await w.runSend(); w.resend.plan = null
    await w.sql(`UPDATE sent_emails SET lock_until = $1`, [`${DAY} 11:07:00`]); await w.sql(`UPDATE drafts SET body_markdown = body_markdown || ' More.'`)
    expect(await now()).toMatchObject({ status: 409, body: { error: expect.stringContaining('right now') } }); once(0)
  })
  it('the day’s own issue is found, whatever was sent after it', async () => {
    await w.addReaders(1); await w.readyIssue(DAY, { zh: false }); seven(); await w.runSend(); nine()
    await compose({ subject: 'Extra', bodyMarkdown: `${w.BODY} Extra.`, frequencies: ['daily'], languages: ['en'] })
    const { GET } = await import('@/app/api/history/route')
    expect(await (await GET(w.get('/x?limit=1'))).json()).toMatchObject({ emails: [{ subject: 'Extra' }], today: { subject: 'Rates went up' } })
    expect((await now()).body).toMatchObject({ alreadySent: true, sent: 1 }); expect(got()).toHaveLength(2)
  })
})

describe('sending from Compose', () => {
  const mail = { subject: 'By hand', bodyMarkdown: w.BODY, frequencies: ['daily'], languages: ['en'] }
  it('a double click is one send', async () => {
    await w.addReaders(3)
    const [a, b] = await Promise.all([compose(mail), compose(mail)])
    expect([a.status, b.status].sort()).toEqual([200, 409]); once(3)
    expect((await compose(mail)).body).toMatchObject({ success: true, alreadySent: true, sent: 3 }); once(3)
  })
  it('the morning job does not repeat an issue already sent by hand', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T10:00:00Z`)
    expect((await compose(mail)).status).toBe(200); seven(); await w.runSend(); once(3)
  })
  it('nothing accepted is an error, not "Sent to 0"', async () => {
    await w.addReaders(3); w.resend.plan = () => error(403, 'validation_error', 'not verified')
    expect(await compose(mail)).toMatchObject({ status: 502, body: { error: expect.stringContaining('not verified') } })
  })
  it('nobody matching leaves no empty issue on the site', async () => {
    expect((await compose(mail)).status).toBe(400); expect(await w.sql('SELECT 1 FROM sent_emails')).toHaveLength(0)
  })
  it('a Chinese-only send is a Chinese email', async () => {
    await w.addReader('zh@example.com', { language: 'zh' }); await w.addReader('en@example.com')
    await compose({ subject: '加息了', bodyMarkdown: w.BODY_ZH, languages: ['zh'], frequencies: ['daily'] })
    expect(got()).toEqual(['zh@example.com']); expect(w.resend.mails[0].html).toContain('lang="zh-CN"'); expect(w.resend.mails[0].html).not.toContain('没有中文版')
    expect((await issue()).slug).toMatch(/^issue-\d{4}-\d{2}-\d{2}$/)
  })
  it('two issues with one subject get two addresses', async () => {
    await w.addReaders(1); w.at(`${DAY}T15:00:00Z`)
    await compose(mail); await compose({ ...mail, bodyMarkdown: w.BODY + ' More.' })
    expect((await w.sql<{ slug: string }>('SELECT slug FROM sent_emails ORDER BY id')).map(r => r.slug)).toEqual(['by-hand', `by-hand-${DAY}`])
  })
})
