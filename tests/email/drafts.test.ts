// Which text becomes the issue: the owner's own always wins, and nothing is
// written over without the owner being asked.
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', NEXT = '2026-07-16'
const OWN = 'My own piece about rents in Toronto. '.repeat(12), MACHINE = 'Machine text here. '.repeat(20)
const to = (a: string) => w.resend.to(a)
const read = async (r: Response) => ({ status: r.status, body: await r.json() })
const save = async (b: object) => { const { POST } = await import('@/app/api/drafts/route'); return read(await POST(w.post('/x', { language: 'en', writtenBy: 'owner', ...b }))) }
const mine = (o: object = {}) => save({ subject: 'Mine', bodyMarkdown: OWN, issueDate: DAY, ...o })
const send = async (b: object) => { const { POST } = await import('@/app/api/send/route'); return read(await POST(w.post('/x', b))) }
const day = async (b: object) => { const { POST } = await import('@/app/api/preview/route'); return read(await POST(w.post('/x', { date: DAY, ...b }))) }
const open = async (q: string) => { const { GET } = await import('@/app/api/drafts/day/route'); return (await read(await GET(w.get(`/x?${q}`)))).body }
const generate = async () => { const { GET } = await import('@/app/api/cron/generate/route'); return read(await GET(w.cronGet('/api/cron/generate'))) }
const pushed = async (date = DAY) => { const { POST } = await import('@/app/api/cron/preview/route'); return read(await POST(w.cronGet(`/api/cron/preview?date=${date}`))) }
const on = async () => { await w.setting('autosend_enabled', 'true'); await w.setting('schedule_frequency', 'daily'); await w.setting('from_email', 'brief@example.com') }
const drafts = () => w.sql(`SELECT subject, written_by FROM drafts WHERE issue_date='${DAY}' AND language='en'`)
/** The queue file for the day is on GitHub. `during` runs while it is being fetched. */
function queue(file: { subject: string; bodyMarkdown: string }, during?: () => Promise<unknown>) {
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (u: RequestInfo | URL, i?: RequestInit) => {
    if (!String(u).includes(`${DAY}.en.json`)) return real(u, i)
    await during?.()
    return Response.json(file)
  })
}

describe('the owner’s own text', () => {
  it('saved while the pushed AI file is being fetched: it survives', async () => {
    await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T08:00:00Z`)
    queue({ subject: 'AI', bodyMarkdown: MACHINE }, () => mine())
    expect((await pushed()).body.reason).toBe('owner_wrote_it')
    expect(await drafts()).toEqual([{ subject: 'Mine', written_by: 'owner' }])
  })
  it('saved while the 5 AM job fetches: one draft, and it is the one previewed and sent', async () => {
    await w.addReader('en@example.com'); await on(); w.at(`${DAY}T09:05:00Z`)
    queue({ subject: 'AI', bodyMarkdown: MACHINE }, () => mine())
    await generate(); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(await drafts()).toEqual([{ subject: 'Mine', written_by: 'owner' }])
    expect(to('owner@example.com').at(-1)!.subject).toContain('Mine')
    expect(to('en@example.com').map(m => m.subject)).toEqual(['Mine'])
  })
  it('an AI draft the owner edited is theirs too, in either language', async () => {
    await w.readyIssue(DAY); w.at(`${DAY}T08:00:00Z`)
    const zh = (await open(`date=${DAY}&language=zh`)).draft
    await save({ id: zh.id, base: zh.updatedAt, subject: '改过', bodyMarkdown: w.BODY_ZH, language: 'zh', writtenBy: 'ai' })
    queue({ subject: 'AI again', bodyMarkdown: MACHINE }); await pushed()
    expect((await w.sql(`SELECT subject FROM drafts WHERE language='zh'`))[0]).toEqual({ subject: '改过' })
    const en = (await open(`date=${DAY}`)).draft
    await save({ id: en.id, base: en.updatedAt, subject: 'Fixed', bodyMarkdown: MACHINE, writtenBy: 'ai' })
    expect((await pushed()).body.reason).toBe('owner_wrote_it')
    expect(await drafts()).toEqual([{ subject: 'Fixed', written_by: 'ai' }])
  })
  it('the import button and the queue endpoint leave it alone', async () => {
    await on(); w.at(`${DAY}T08:00:00Z`); await mine(); queue({ subject: 'AI', bodyMarkdown: MACHINE })
    expect((await day({ action: 'import' })).status).toBe(409)
    const { POST } = await import('@/app/api/drafts/queue/route')
    const r = await read(await POST(w.post('/x', { subject: 'AI', bodyMarkdown: MACHINE }, { authorization: `Bearer ${w.CRON}` })))
    expect(r).toMatchObject({ status: 409, body: { error: 'owner_wrote_it', issueDate: DAY } })
    expect(await drafts()).toEqual([{ subject: 'Mine', written_by: 'owner' }])
  })
})

describe('a draft with no date', () => {
  it('is never picked up by the morning job, which says it is there', async () => {
    await w.addReader('en@example.com'); await on(); w.at(`${DAY}T09:05:00Z`)
    await mine({ issueDate: null, subject: 'Half an idea' })
    expect((await generate()).body.reason).toBe('no_draft')
    w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(to('en@example.com')).toEqual([])
    expect(to('owner@example.com').at(-1)!.html).toContain('Half an idea')
  })
  it('Write opens on the next morning still free, and says which', async () => {
    await on(); w.at(`${DAY}T15:00:00Z`)
    expect(await open('')).toMatchObject({ date: NEXT, draft: null })
    w.at(`${DAY}T08:00:00Z`)
    expect(await open('')).toMatchObject({ date: DAY, runsLeft: true })
    expect(await open('date=none')).toMatchObject({ date: null, draft: null })
  })
})

describe('two tabs', () => {
  it('a save typed on an old version is refused, says what is there, and goes through once the owner says so', async () => {
    await on(); w.at(`${DAY}T01:00:00Z`)
    const first = (await mine()).body
    w.at(`${DAY}T01:05:00Z`); const second = await mine({ id: first.id, base: first.updatedAt, subject: 'From the phone' }); expect(second.status).toBe(200)
    const late = { id: first.id, base: first.updatedAt, subject: 'From the laptop' }
    expect(await mine(late)).toMatchObject({ status: 409, body: { code: 'changed', there: { subject: 'From the phone' }, next: NEXT } })
    expect((await drafts())[0].subject).toBe('From the phone')
    expect((await mine({ ...late, replace: true })).body.subject).toBe('From the laptop')
  })
  it('Send now refuses an old version too, and mails nobody', async () => {
    await w.addReader('en@example.com'); await on(); w.at(`${DAY}T14:30:00Z`)
    const first = (await mine()).body
    w.at(`${DAY}T14:31:00Z`); await mine({ id: first.id, base: first.updatedAt, subject: 'Newer' })
    expect(await send({ draftId: first.id, base: first.updatedAt })).toMatchObject({ status: 409, body: { code: 'changed' } })
    expect(to('en@example.com')).toEqual([])
  })
  it('two first saves for one day make one draft', async () => {
    const issueDate = '2026-12-28' // the index covers mornings from this version on
    await on(); w.at(`${issueDate}T01:00:00Z`)
    const both = await Promise.all([mine({ subject: 'A', issueDate }), mine({ subject: 'B', issueDate })])
    expect(both.map(r => r.status).sort()).toEqual([201, 409]); expect(await w.sql(`SELECT id FROM drafts`)).toHaveLength(1)
  })
})

describe('stopped, then written', () => {
  it('a new issue puts the day back on, says so, and goes out', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T09:30:00Z`)
    const { signAction } = await import('@/lib/secret'), { POST } = await import('@/app/api/skip/route')
    await POST(w.form('/api/skip', { date: DAY, token: signAction(`skip:${DAY}`) }))
    expect(await mine()).toMatchObject({ status: 200, body: { unskipped: true, previewTo: 'owner@example.com' } })
    w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(to('en@example.com').map(m => m.subject)).toEqual(['Mine'])
  })
  it('stopping an issue that already went out says so', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(await day({ action: 'skip' })).toMatchObject({ status: 409, body: { error: expect.stringContaining('already went out') } })
  })
  it('putting it back after the last run says it will not send itself', async () => {
    await w.readyIssue(DAY); w.at(`${DAY}T14:30:00Z`); await day({ action: 'skip' })
    expect((await day({ action: 'unskip' })).body).toEqual({ ok: true, willSend: false })
  })
  it('a day that is out, or over, takes no new draft', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(await mine()).toMatchObject({ status: 409, body: { code: 'day_sent', next: NEXT } })
    expect((await mine({ issueDate: '2026-07-10' })).body.code).toBe('day_past')
  })
})

describe('AI drafts switched off', () => {
  it('an AI draft already in place does not go out either', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY); await w.setting('ai_drafts', 'false'); w.at(`${DAY}T11:05:00Z`)
    expect((await w.runSend()).body.reason).toBe('ai_off'); expect(to('en@example.com')).toEqual([])
  })
})
