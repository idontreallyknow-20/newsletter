// The leads from the first read of the code, each written as a test that
// failed before the fix. L1 to L12 are the names used in docs/email-compliance.md.
import { describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const token = async (email: string) => (await import('@/lib/token')).signEmailToken(email, w.SECRET)

describe('L1 mailing address', () => {
  it('prints the mailing address from Settings in every issue footer', async () => {
    await w.setting('mailing_address', 'PO Box 123, Somewhere ON  A1A 1A1')
    await w.addReader('a@example.com')
    await w.readyIssue('2026-07-15'); w.at('2026-07-15T11:05:00Z')
    await w.runSend()
    expect(w.resend.to('a@example.com')[0].html).toContain('PO Box 123, Somewhere ON')
  })
  it('without an address the issue still goes out and the run log says so', async () => {
    await w.addReader('a@example.com')
    await w.readyIssue('2026-07-15'); w.at('2026-07-15T11:05:00Z')
    await w.runSend()
    expect(w.resend.to('a@example.com')).toHaveLength(1)
    const log = await w.sql<{ message: string }>(`SELECT message FROM send_log WHERE job='send'`)
    expect(log.map(l => l.message).join(' ')).toMatch(/mailing address/i)
  })
})

describe('L2 Chinese welcome email', () => {
  it('has a Chinese page language and footer', async () => {
    await w.subscribe({ email: 'zh@example.com', language: 'zh', frequency: 'daily' })
    const [mail] = w.resend.to('zh@example.com')
    expect(mail.html).toContain('lang="zh-CN"')
    expect(mail.html).toContain('退订')
    expect(mail.html).not.toContain('>Unsubscribe</a>')
  })
})

describe('L3 same choices in both languages', () => {
  it('the welcome email offers the same settings link in English and Chinese', async () => {
    await w.subscribe({ email: 'en@example.com', language: 'en', frequency: 'both' })
    await w.subscribe({ email: 'zh@example.com', language: 'zh', frequency: 'both' })
    const hrefs = (h: string) => Array.from(new Set(Array.from(h.matchAll(/href="([^"]+)"/g)).map(m => new URL(m[1].replace(/&amp;/g, '&')).pathname))).filter(p => /preferences|unsubscribe/.test(p)).sort()
    const freqs = (h: string) => Array.from(h.matchAll(/freq=(\w+)/g)).map(m => m[1]).sort()
    const en = w.resend.to('en@example.com')[0].html, zh = w.resend.to('zh@example.com')[0].html
    expect(freqs(zh)).toEqual(freqs(en))
    expect(hrefs(zh)).toEqual(hrefs(en))
    expect(hrefs(en).length).toBeGreaterThan(0)
  })
})

describe('L4 Resend returns errors instead of throwing', () => {
  it('a rejected welcome email is recorded, not treated as a success', async () => {
    w.resend.plan = () => ({ status: 403, body: { statusCode: 403, name: 'validation_error', message: 'The domain is not verified.' } })
    await w.subscribe({ email: 'a@example.com', language: 'en', frequency: 'daily' })
    const rows = await w.sql<{ status: string; message: string }>(`SELECT * FROM send_log WHERE status='error'`)
    expect(rows).toHaveLength(1)
    expect(rows[0].message).not.toContain('a@example.com')
  })
  it('a rejected preview does not arm the send', async () => {
    await w.setting('from_email', 'brief@example.com')
    await w.sql(`INSERT INTO drafts (subject, body_markdown, language, issue_date) VALUES ('S', $1, 'en', '2026-07-15')`, [w.BODY])
    w.at('2026-07-15T09:05:00Z')
    w.resend.plan = () => ({ status: 403, body: { statusCode: 403, name: 'validation_error', message: 'nope' } })
    const { GET } = await import('@/app/api/cron/generate/route')
    const res = await GET(w.cronGet('/api/cron/generate'))
    expect(res.status).toBe(500)
    const [d] = await w.sql<{ preview_sent_at: Date | null }>(`SELECT preview_sent_at FROM drafts`)
    expect(d.preview_sent_at).toBeNull()
  })
  it('a rejected test send is reported as a failure', async () => {
    await w.setting('from_email', 'brief@example.com')
    w.resend.plan = () => ({ status: 403, body: { statusCode: 403, name: 'validation_error', message: 'nope' } })
    const { POST } = await import('@/app/api/send-test/route')
    expect((await POST(w.post('/api/send-test', { subject: 'S', bodyMarkdown: w.BODY }))).status).toBeGreaterThanOrEqual(500)
  })
  it('readers in a failed batch get the issue on the next run, and nobody gets it twice', async () => {
    await w.addReaders(150)
    await w.readyIssue('2026-07-15', { zh: false }); w.at('2026-07-15T11:05:00Z')
    w.resend.plan = ({ mails }) => mails.length === 50 ? { status: 500, body: { statusCode: 500, name: 'application_error', message: 'boom' } } : null
    await w.runSend()
    expect(w.resend.mails.filter(m => /^r\d/.test(m.to[0]))).toHaveLength(100)
    w.resend.plan = null; w.at('2026-07-15T12:05:00Z')
    await w.runSend()
    const got = w.resend.mails.filter(m => /^r\d/.test(m.to[0])).map(m => m.to[0])
    expect(got).toHaveLength(150)
    expect(new Set(got).size).toBe(150)
  })
})

describe('L5 opening a link changes nothing', () => {
  it('GET /api/unsubscribe leaves the reader on the list', async () => {
    await w.addReader('a@example.com')
    const { GET } = await import('@/app/api/unsubscribe/route')
    const res = await GET(w.get(`/api/unsubscribe?email=a%40example.com&token=${await token('a@example.com')}`))
    expect((await w.reader('a@example.com')).status).toBe('active')
    expect(res.status).toBeGreaterThanOrEqual(300); expect(res.status).toBeLessThan(400)
  })
  it('GET /api/preferences leaves the settings alone and carries the choice to the page', async () => {
    await w.addReader('a@example.com')
    const { GET } = await import('@/app/api/preferences/route')
    const res = await GET(w.get(`/api/preferences?email=a%40example.com&token=${await token('a@example.com')}&freq=weekly&lang=zh`))
    expect(await w.reader('a@example.com')).toMatchObject({ frequency: 'daily', language: 'en' })
    const to = new URL(res.headers.get('location')!)
    expect(to.pathname).toBe('/preferences')
    expect(to.searchParams.get('freq')).toBe('weekly')
  })
  it('GET /api/skip does not skip the day', async () => {
    await w.readyIssue('2026-07-15')
    const { signActionToken } = await import('@/lib/token')
    const { GET } = await import('@/app/api/skip/route')
    const res = await GET(w.get(`/api/skip?date=2026-07-15&token=${signActionToken('skip:2026-07-15', w.SECRET)}`))
    expect(res.status).toBe(200)
    expect((await w.sql<{ skipped_at: Date | null }>(`SELECT skipped_at FROM drafts WHERE language='en'`))[0].skipped_at).toBeNull()
  })
})

describe('L6 no signing secret', () => {
  it('an empty secret can not be used to forge an unsubscribe', async () => {
    await w.addReader('a@example.com')
    delete process.env.EMAIL_TOKEN_SECRET; delete process.env.DASHBOARD_PASSWORD
    const { createHmac } = await import('node:crypto')
    const forged = createHmac('sha256', '').update('a@example.com').digest('hex')
    const { POST } = await import('@/app/api/unsubscribe/route')
    await POST(w.post(`/api/unsubscribe?email=a%40example.com&token=${forged}`, ''))
    expect((await w.reader('a@example.com')).status).toBe('active')
  })
  it('the daily send refuses to run instead of mailing links signed with nothing', async () => {
    await w.addReader('a@example.com')
    await w.readyIssue('2026-07-15'); w.at('2026-07-15T11:05:00Z')
    delete process.env.EMAIL_TOKEN_SECRET; delete process.env.DASHBOARD_PASSWORD
    const res = await w.runSend()
    expect(res.status).toBe(500)
    expect(w.resend.to('a@example.com')).toHaveLength(0)
  })
})

describe('L7 double opt-in', () => {
  it('when the setting is on, a new address gets a confirmation and no issues until it is pressed', async () => {
    await w.setting('double_opt_in', 'true')
    const res = await w.subscribe({ email: 'a@example.com', language: 'en', frequency: 'daily' })
    expect(res.body).toEqual({ success: true, confirm: true })
    expect((await w.reader('a@example.com')).status).toBe('pending')
    await w.readyIssue('2026-07-15'); w.at('2026-07-15T11:05:00Z')
    await w.runSend()
    expect(w.resend.to('a@example.com').map(m => m.subject)).toEqual([expect.stringMatching(/confirm/i)])
  })
})

describe('L8 signup never says who is on the list', () => {
  it('gives the same answer for new, active, unsubscribed, bounced and archived addresses', async () => {
    await w.addReader('active@example.com')
    await w.addReader('gone@example.com', { status: 'unsubscribed' })
    await w.addReader('old@example.com', { status: 'archived' })
    await w.addReader('bounced@example.com', { status: 'bounced' })
    const answers = []
    for (const [i, name] of ['new', 'active', 'gone', 'old', 'bounced'].entries()) answers.push(await w.subscribe({ email: `${name}@example.com`, language: 'en', frequency: 'daily' }, `203.0.113.${i}`))
    for (const a of answers) expect(a).toEqual(answers[0])
    expect(answers[0]).toEqual({ status: 200, body: { success: true } })
  })
})

describe('L9 rate limit is shared', () => {
  it('counts across server instances', async () => {
    let blocked = 0
    for (let i = 0; i < 30; i++) {
      vi.resetModules() // a cold start: module memory is gone
      const r = await w.subscribe({ email: `n${i}@example.com`, language: 'en', frequency: 'daily' })
      if (r.status === 429) blocked++
    }
    expect(blocked).toBeGreaterThan(0)
  })
})

describe('L10 double click', () => {
  it('two signups at once both succeed and make one reader and one welcome email', async () => {
    const body = { email: 'fast@example.com', language: 'en', frequency: 'daily' }
    const both = await Promise.all([w.subscribe(body), w.subscribe(body)])
    expect(both.map(r => r.status)).toEqual([200, 200])
    expect(await w.sql(`SELECT 1 FROM subscribers WHERE email='fast@example.com'`)).toHaveLength(1)
    expect(w.resend.to('fast@example.com')).toHaveLength(1)
  })
})

describe('L11 coming back needs the reader', () => {
  it('typing the address of someone who left does not put them back', async () => {
    await w.addReader('gone@example.com', { status: 'unsubscribed' })
    await w.subscribe({ email: 'gone@example.com', language: 'en', frequency: 'daily' })
    expect((await w.reader('gone@example.com')).status).toBe('unsubscribed')
    expect(w.resend.to('gone@example.com')).toHaveLength(1)
    expect(w.resend.to('gone@example.com')[0].html).toContain('/confirm?')
  })
})

describe('L12 seven o’clock in Toronto all year', () => {
  const crons = (JSON.parse(fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8')) as { crons: { path: string; schedule: string }[] }).crons
    .filter(c => c.path.startsWith('/api/cron/send')).map(c => Number(c.schedule.split(' ')[1]))
  const hourSent = async (day: string) => {
    await w.addReader('a@example.com')
    await w.readyIssue(day)
    for (const h of crons.sort((a, b) => a - b)) {
      w.at(`${day}T${String(h).padStart(2, '0')}:07:00Z`)
      await w.runSend()
      if (w.resend.to('a@example.com').length) return Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', hourCycle: 'h23' }).format(new Date()))
    }
    return null
  }
  it.each([['summer', '2026-07-15'], ['winter', '2027-01-15'], ['the day clocks go forward', '2027-03-14'], ['the day after', '2027-03-15'], ['the day clocks go back', '2027-11-07'], ['the day after that', '2027-11-08']])('%s (%s)', async (_n, day) => {
    expect(await hourSent(day)).toBe(7)
  })
})
