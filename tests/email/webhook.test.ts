import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const event = (type: string, extra: object = {}, to = 'a@example.com') => ({ type, created_at: '2026-07-15T12:00:00Z', data: { email_id: 're_1', to: [to], ...extra } })
async function hook(body: unknown, o: { id?: string; key?: string; ageS?: number; tamper?: boolean; headers?: Record<string, string> } = {}) {
  const raw = JSON.stringify(body), id = o.id ?? 'msg_1', time = String(Math.floor(Date.now() / 1000) - (o.ageS ?? 0))
  const key = Buffer.from((o.key ?? process.env.RESEND_WEBHOOK_SECRET ?? '').replace('whsec_', ''), 'base64')
  const sig = createHmac('sha256', key).update(`${id}.${time}.${raw}`).digest('base64')
  const { POST } = await import('@/app/api/webhooks/resend/route')
  const res = await POST(new Request(`${w.BASE}/api/webhooks/resend`, { method: 'POST', body: o.tamper ? raw.replace('a@', 'b@') : raw, headers: { 'svix-id': id, 'svix-timestamp': time, 'svix-signature': `v1,AAAA v1,${sig}`, ...o.headers } }))
  await w.settle(); return res.status
}
const status = async (e = 'a@example.com') => (await w.reader(e)).status

describe('Resend webhook', () => {
  it.each([
    ['a mailbox that does not exist', event('email.bounced', { bounce: { type: 'Permanent' } }), 'bounced'],
    ['a full mailbox', event('email.bounced', { bounce: { type: 'Transient' } }), 'active'],
    ['a spam complaint', event('email.complained'), 'complained'],
    ['an address Resend already blocks', event('email.suppressed'), 'bounced'],
    ['a normal delivery', event('email.delivered'), 'active'],
    ['an event we do not know', event('email.somersault'), 'active'],
  ])('%s', async (_n, body, after) => { await w.addReader('a@example.com'); expect(await hook(body)).toBe(200); expect(await status()).toBe(after) })

  it('the next issue skips them', async () => {
    await w.addReader('a@example.com'); await w.addReader('b@example.com'); await hook(event('email.complained'))
    await w.readyIssue('2026-07-15'); w.at('2026-07-15T11:05:00Z'); await w.runSend()
    expect(w.resend.to('a@example.com')).toHaveLength(0); expect(w.resend.to('b@example.com')).toHaveLength(1)
  })
  it('refuses a wrong key, a changed body, an old request and missing headers', async () => {
    await w.addReader('a@example.com'); await w.addReader('b@example.com')
    const body = event('email.complained')
    expect(await hook(body, { key: Buffer.from('some-other-secret-key').toString('base64') })).toBe(401)
    expect(await hook(body, { tamper: true })).toBe(401)
    expect(await hook(body, { ageS: 600 })).toBe(401)
    expect(await hook(body, { headers: { 'svix-signature': '' } })).toBe(401)
    expect([await status(), await status('b@example.com')]).toEqual(['active', 'active'])
  })
  it('is shut when no secret is set', async () => {
    await w.addReader('a@example.com')
    for (const s of [undefined, '', 'whsec_']) { if (s === undefined) delete process.env.RESEND_WEBHOOK_SECRET; else process.env.RESEND_WEBHOOK_SECRET = s; expect(await hook(event('email.complained'))).toBe(401) }
    expect(await status()).toBe('active')
  })
  it('the same event twice is handled once, and a failed one can be sent again', async () => {
    await w.addReader('a@example.com')
    const real = (globalThis as { __emailDb?: unknown }).__emailDb
    w.breakDatabase(); expect(await hook(event('email.complained'))).toBe(500)
    ;(globalThis as { __emailDb?: unknown }).__emailDb = real
    expect(await hook(event('email.complained'))).toBe(200); expect(await status()).toBe('complained')
    await w.sql(`UPDATE subscribers SET status='active'`); expect(await hook(event('email.complained'))).toBe(200); expect(await status()).toBe('active')
  })
  it('a late "delivered" does not cover a complaint, and a bounce does not undo an unsubscribe', async () => {
    await w.addReader('a@example.com'); await w.readyIssue('2026-07-15'); w.at('2026-07-15T11:05:00Z'); await w.runSend()
    await hook(event('email.complained'), { id: 'm1' }); await hook(event('email.delivered'), { id: 'm2' })
    expect((await w.sql<{ event: string }>('SELECT event FROM deliveries'))[0].event).toBe('complained')
    await w.addReader('c@example.com', { status: 'unsubscribed' }); await hook(event('email.bounced', { bounce: { type: 'Permanent' } }, 'c@example.com'), { id: 'm3' })
    expect(await status('c@example.com')).toBe('unsubscribed')
  })
})
