// Nobody gets the same issue twice, whatever Resend, the server or the owner does.
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', NEXT = '2026-07-16'
const mails = () => w.resend.mails.filter(m => !m.to.includes('owner@example.com'))
const err = (status: number, name: string) => ({ status, body: { statusCode: status, name, message: name } })
const onBatch = (answer: () => ReturnType<typeof err> | 'lost-reply' | null) => { w.resend.plan = ({ path }) => path.endsWith('/batch') ? answer() : null }
const generate = async () => { const { GET } = await import('@/app/api/cron/generate/route'); await GET(w.cronGet('/api/cron/generate')) }
const post = async (path: 'drafts' | 'send', body: unknown) => { const { POST } = await (path === 'send' ? import('@/app/api/send/route') : import('@/app/api/drafts/route')); const r = await POST(w.post('/x', body)); return { status: r.status, body: await r.json() } }

describe('an answer that never came', () => {
  it('then "too many requests" on the next run, then a third run: one copy each', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`)
    onBatch(() => 'lost-reply'); await w.runSend(); expect(mails()).toHaveLength(3)
    onBatch(() => err(429, 'rate_limit_exceeded')); w.at(`${DAY}T12:05:00Z`); await w.runSend()
    w.resend.plan = null; w.at(`${DAY}T13:05:00Z`); await w.runSend()
    expect(mails()).toHaveLength(3)
    expect(await w.sql(`SELECT DISTINCT status, batch_key FROM deliveries`)).toEqual([{ status: 'sent', batch_key: null }])
  })
  it('then out of quota in the same run: one copy each', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`)
    let n = 0
    onBatch(() => n++ === 0 ? 'lost-reply' : err(429, 'daily_quota_exceeded')); await w.runSend()
    w.resend.plan = null; w.at(`${DAY}T12:05:00Z`); await w.runSend()
    expect(mails()).toHaveLength(3)
  })
  it('then a flat refusal: the batch keeps its key and its place in line', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`)
    onBatch(() => 'lost-reply'); await w.runSend()
    onBatch(() => err(422, 'validation_error')); w.at(`${DAY}T12:05:00Z`); await w.runSend()
    const [d] = await w.sql<{ batch_key: string | null; retryable: boolean }>(`SELECT batch_key, retryable FROM deliveries LIMIT 1`)
    expect(d.batch_key).toBeTruthy(); expect(d.retryable).toBe(true)
    w.resend.plan = null; w.at(`${DAY}T13:05:00Z`); await w.runSend()
    expect(mails()).toHaveLength(3)
  })
})

describe('the same text again', () => {
  it('sent by hand, it is used up: the morning job leaves it alone, and a stray line end does not make it new', async () => {
    await w.addReaders(2); await w.setting('autosend_enabled', 'true'); await w.setting('schedule_frequency', 'daily'); w.at(`${DAY}T15:00:00Z`)
    const text = { subject: 'By hand', bodyMarkdown: `${w.BODY}\n` }
    const { body: draft } = await post('drafts', { ...text, language: 'en', writtenBy: 'owner' })
    expect((await post('send', { draftId: draft.id, base: draft.updatedAt, frequencies: ['daily'], languages: ['en'] })).body).toMatchObject({ sent: 2 })
    expect((await w.sql<{ used_at: Date | null }>(`SELECT used_at FROM drafts`))[0].used_at).toBeTruthy()
    w.at(`${NEXT}T09:05:00Z`); await generate(); w.at(`${NEXT}T11:05:00Z`); await w.runSend()
    await post('drafts', { subject: 'By hand', bodyMarkdown: w.BODY, issueDate: '2026-07-17', writtenBy: 'owner' })
    w.at('2026-07-17T09:05:00Z'); await generate(); w.at('2026-07-17T11:05:00Z'); await w.runSend()
    expect(mails()).toHaveLength(2)
  })
  it('sent months ago by a version that kept no list: whoever was on the list then is left out, newer readers get it', async () => {
    await w.addReader('then@example.com'); await w.sql(`UPDATE subscribers SET created_at = '2026-04-01'`); await w.addReader('since@example.com')
    await w.readyIssue(DAY, { zh: false })
    await w.sql(`INSERT INTO sent_emails (subject, body_markdown, slug, recipient_count, sent_at) VALUES ('May note',$1,'may-note',1,'2026-05-01')`, [`${w.BODY}\n`])
    w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(mails().flatMap(m => m.to)).toEqual(['since@example.com'])
  })
})
