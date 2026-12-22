// Until July 2026 an address was stored the way it was typed. Everything that looks one up has to find those rows too.
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', OLD = 'Ada.Lovelace@Example.com', NOW = 'ada.lovelace@example.com'
const links = async (email = OLD) => (await import('@/lib/links')).readerLinks(email, w.BASE)
const rows = () => w.sql<{ email: string; status: string; language: string; frequency: string }>(`SELECT email, status, language, frequency FROM subscribers ORDER BY id`)
const statuses = async () => (await rows()).map(r => r.status)
const ada = () => w.resend.mails.filter(m => m.to[0].toLowerCase() === NOW)
const morning = async (o: Parameters<typeof w.readyIssue>[1] = { zh: false }) => { await w.readyIssue(DAY, o); w.at(`${DAY}T11:05:00Z`); return w.runSend() }

describe('a reader stored with capital letters', () => {
  it('gets the issue, and the unsubscribe link in it works', async () => {
    await w.addReader(OLD); await morning(); expect(ada()).toHaveLength(1)
    const { POST } = await import('@/app/api/unsubscribe/route'), q = w.linkIn(ada()[0].html, '/unsubscribe').searchParams
    expect(w.where(await POST(w.form('/api/unsubscribe', { page: '1', email: q.get('email')!, token: q.get('token')! }))).q.get('t')).toBeTruthy() // the undo is only offered to someone who was found
    expect(await statuses()).toEqual(['unsubscribed'])
  })
  it('one-click from the mail app works', async () => {
    await w.addReader(OLD); await morning()
    const { POST } = await import('@/app/api/unsubscribe/route'), url = ada()[0].headers!['List-Unsubscribe'].match(/<(https[^>]+)>/)![1]
    expect((await POST(new Request(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' }))).status).toBe(200)
    expect(await statuses()).toEqual(['unsubscribed'])
  })
  it('the settings page finds them, and saves', async () => {
    await w.addReader(OLD, { frequency: 'weekly' })
    const q = new URL((await links()).preferences).searchParams, { linkedReader } = await import('@/lib/reader-page'), { POST } = await import('@/app/api/preferences/route')
    expect((await linkedReader(Object.fromEntries(q))).row).toMatchObject({ status: 'active', frequency: 'weekly' })
    await POST(w.form('/api/preferences', { email: q.get('email')!, token: q.get('token')!, freq: 'daily', lang: 'zh' }))
    expect(await rows()).toMatchObject([{ frequency: 'daily', language: 'zh' }])
  })
  it('a spam complaint and a bounce are kept', async () => {
    const { createHmac } = await import('node:crypto'), { POST } = await import('@/app/api/webhooks/resend/route')
    const hook = async (id: string, event: object) => {
      const raw = JSON.stringify(event), time = String(Math.floor(Date.now() / 1000)), key = Buffer.from(process.env.RESEND_WEBHOOK_SECRET!.replace('whsec_', ''), 'base64')
      await POST(new Request(`${w.BASE}/x`, { method: 'POST', body: raw, headers: { 'svix-id': id, 'svix-timestamp': time, 'svix-signature': `v1,${createHmac('sha256', key).update(`${id}.${time}.${raw}`).digest('base64')}` } })); await w.settle()
    }
    await w.addReader(OLD)
    await hook('m1', { type: 'email.bounced', data: { to: [OLD], bounce: { type: 'Permanent' } } }); expect(await statuses()).toEqual(['bounced'])
    await hook('m2', { type: 'email.complained', data: { to: [NOW] } }); expect(await statuses()).toEqual(['complained'])
  })
  it('signing up again, adding by hand and an import make no second row', async () => {
    await w.addReader(OLD); await w.subscribe({ email: NOW })
    const byHand = await import('@/app/api/subscribers/route'), imp = await import('@/app/api/subscribers/import/route')
    expect(await (await byHand.POST(w.post('/x', { email: NOW }))).json()).toEqual({ error: 'They already get it' })
    expect(await (await imp.POST(w.post('/x', { rows: [{ email: NOW }, { email: 'b@example.com' }] }))).json()).toMatchObject({ inserted: 1 })
    expect((await rows()).map(r => r.email)).toEqual([OLD, 'b@example.com']); expect(w.resend.mails).toEqual([]) // active already, so no mail either
  })
  it('left, then signs up again: asked first, and back only after the button', async () => {
    await w.addReader(OLD, { status: 'unsubscribed' }); await w.subscribe({ email: NOW, frequency: 'daily' }); expect(await statuses()).toEqual(['unsubscribed'])
    const { POST } = await import('@/app/api/confirm/route'), t = w.linkIn(ada()[0].html, '/confirm').searchParams.get('t')!
    expect(w.where(await POST(w.form('/api/confirm', { t }))).q.get('done')).toBe('back'); expect(await statuses()).toEqual(['active'])
  })
  it('erased: no spelling of the address is left anywhere', async () => {
    await w.addReader(OLD); await morning(); await w.sql(`INSERT INTO subscribers (email) VALUES ($1)`, [NOW])
    await w.sql(`INSERT INTO deliveries (sent_email_id, email, status) SELECT id, $1, 'sent' FROM sent_emails`, [NOW]) // the old version mailed both
    const { DELETE } = await import('@/app/api/subscribers/[id]/route'), [{ id }] = await w.sql<{ id: number }>(`SELECT id FROM subscribers WHERE email = $1`, [NOW])
    await DELETE(w.get('/x'), { params: Promise.resolve({ id: String(id) }) })
    for (const t of ['subscribers', 'deliveries', 'send_log']) expect(JSON.stringify(await w.sql(`SELECT * FROM ${t}`)).toLowerCase()).not.toContain(NOW)
  })
})

describe('one address in two spellings, from before', () => {
  const both = async (old: string, now: string) => { await w.addReader(OLD, { status: old }); await w.addReader(NOW, { status: now }) }
  it('gets one mail, in the language and at the pace picked last', async () => {
    await w.addReader(OLD, { language: 'en' }); await w.addReader(NOW, { language: 'zh' }); await w.addReader('b@example.com'); await morning({})
    expect(ada().map(m => m.subject)).toEqual(['加息了']); expect(w.resend.to('b@example.com')).toHaveLength(1)
    const { GET } = await import('@/app/api/send/route'); expect(await (await GET(w.get('/x?date=today'))).json()).toEqual({ readers: 2 })
  })
  it.each([['active', 'unsubscribed'], ['unsubscribed', 'active'], ['complained', 'active'], ['active', 'bounced']])('%s and %s: no mail', async (old, now) => {
    await both(old, now); await w.addReader('b@example.com'); await morning()
    expect(ada()).toEqual([]); expect(w.resend.to('b@example.com')).toHaveLength(1)
  })
  it('one spelling leaves after the list was made: out before the next batch', async () => {
    await w.addReader('b@example.com'); await both('active', 'active'); w.resend.plan = () => ({ status: 429, body: { statusCode: 429, name: 'rate_limit_exceeded', message: 'x' } }); await morning(); w.resend.plan = null
    await w.sql(`UPDATE subscribers SET status = 'unsubscribed' WHERE email = $1`, [OLD]); w.at(`${DAY}T12:05:00Z`); await w.runSend(); expect(ada()).toEqual([])
  })
  it('leaving takes both off, and a button never brings back someone who complained', async () => {
    await both('active', 'active'); const { leave, acceptGrant } = await import('@/lib/readers'); await leave(NOW); expect(await statuses()).toEqual(['unsubscribed', 'unsubscribed'])
    const back = { purpose: 'return' as const, email: NOW, language: 'en' as const, frequency: 'daily' as const, exp: 0 }
    await w.sql(`UPDATE subscribers SET status = 'complained' WHERE email = $1`, [OLD]); expect(await acceptGrant(back)).toBe(false); expect(await statuses()).toEqual(['complained', 'unsubscribed'])
    await w.sql(`UPDATE subscribers SET status = 'unsubscribed'`); expect(await acceptGrant(back)).toBe(true); expect(await statuses()).toEqual(['active', 'active'])
  })
  it('the settings page shows the strictest answer', async () => {
    await both('unsubscribed', 'active'); const { linkedReader } = await import('@/lib/reader-page')
    expect((await linkedReader(Object.fromEntries(new URL((await links()).preferences).searchParams))).row).toMatchObject({ status: 'unsubscribed' })
  })
})
