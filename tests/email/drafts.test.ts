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

describe('a headline with no text', () => {
  const headline = async (o: object = {}) => save({ subject: 'My headline', previewText: '', bodyMarkdown: ' \n', issueDate: DAY, ...o })
  it('does not replace an AI draft that has text, and the day still has its issue', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T01:00:00Z`)
    const ai = (await open(`date=${DAY}`)).draft
    for (const replace of [false, true]) expect(await headline({ id: ai.id, base: ai.updatedAt, replace })).toMatchObject({ status: 409, body: { code: 'no_text' } })
    w.at(`${DAY}T11:05:00Z`); await w.runSend(); expect(to('en@example.com').map(m => m.subject)).toEqual(['Rates went up'])
  })
  it('saved before the AI draft came: that one goes out, and the headline waits as a draft with no day', async () => {
    await w.addReader('en@example.com'); await on(); w.at(`${DAY}T01:00:00Z`); await headline()
    expect((await day({ action: 'import' })).body.error).toMatch(/not found on GitHub/) // not "You already wrote one"
    queue({ subject: 'AI', bodyMarkdown: MACHINE }); w.at(`${DAY}T09:05:00Z`); await generate(); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(to('en@example.com').map(m => m.subject)).toEqual(['AI'])
    expect(await w.sql(`SELECT subject, issue_date FROM drafts WHERE written_by='owner'`)).toEqual([{ subject: 'My headline', issue_date: null }])
  })
  it('does not hide the file on GitHub', async () => {
    await on(); w.at(`${DAY}T01:00:00Z`); await headline(); queue({ subject: 'AI', bodyMarkdown: MACHINE })
    const files = globalThis.fetch
    vi.stubGlobal('fetch', async (u: RequestInfo | URL, i?: RequestInit) => String(u).includes('/contents/queue') ? Response.json([{ name: `${DAY}.en.json` }]) : files(u, i))
    const { GET } = await import('@/app/api/preview/route')
    expect((await (await GET()).json()).items).toMatchObject([{ issueDate: DAY, source: 'github', subject: 'AI' }])
  })
})

describe('the same words saved twice', () => {
  it('the answer to the first save was lost: the second is a success, with or without a day', async () => {
    await on(); w.at(`${DAY}T01:00:00Z`)
    const first = await mine(); w.at(`${DAY}T01:01:00Z`)
    expect(await mine()).toMatchObject({ status: 200, body: { id: first.body.id } })
    expect((await mine({ id: first.body.id, base: '2026-07-01T00:00:00Z' })).status).toBe(200)
    const loose = await mine({ issueDate: null }); expect((await mine({ issueDate: null })).body.id).toBe(loose.body.id)
    expect(await w.sql(`SELECT id FROM drafts`)).toHaveLength(2)
  })
  it('also when that morning went out in between, and it is not offered for another day', async () => {
    await w.addReader('en@example.com'); await on(); w.at(`${DAY}T10:00:00Z`); await mine(); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect((await mine()).status).toBe(200); expect((await mine({ bodyMarkdown: `${OWN} More.` })).body.code).toBe('day_sent')
  })
  it('a loose draft given a day that has one: neither is lost, and neither is called sent', async () => {
    await on(); await w.readyIssue(NEXT, { zh: false }); w.at(`${DAY}T15:00:00Z`)
    const d = (await mine({ issueDate: null })).body
    await mine({ id: d.id, base: d.updatedAt, issueDate: NEXT, replace: true })
    expect(await w.sql(`SELECT subject, issue_date, used_at FROM drafts ORDER BY issue_date`)).toEqual([{ subject: 'Mine', issue_date: NEXT, used_at: null }, { subject: 'Rates went up', issue_date: null, used_at: null }])
  })
})

describe('what your own emails say', () => {
  const owner = () => to('owner@example.com')
  it('written the night before is ready, and only counts as held once the preview job is over', async () => {
    await on(); w.at(`${DAY}T02:00:00Z`); await mine({ issueDate: DAY })
    const reason = async () => { const { GET } = await import('@/app/api/preview/route'); return [(await (await GET()).json()).items[0].reason, (await open(`date=${DAY}`)).blocker] }
    expect(await reason()).toEqual([null, null]); w.at(`${DAY}T09:30:00Z`); expect(await reason()).toEqual([null, null])
    w.at(`${DAY}T10:01:00Z`); expect(await reason()).toEqual(['no_preview', 'no_preview'])
  })
  it('a day with no send gets no alarm', async () => {
    await on(); await w.setting('schedule_frequency', 'weekdays'); w.at('2026-07-18T09:05:00Z'); expect((await generate()).body.reason).toBe('not_send_day')
    await w.setting('schedule_frequency', 'daily'); await w.setting('autosend_enabled', 'false'); await generate(); expect(owner()).toEqual([])
  })
  it('sent by hand at 2 AM: no preview that says 7:00', async () => {
    await w.addReader('en@example.com'); await on(); w.at(`${DAY}T06:00:00Z`); await send({ draftId: (await mine()).body.id })
    w.at(`${DAY}T09:05:00Z`); expect((await generate()).body.reason).toBe('already_sent'); expect(owner()).toEqual([])
  })
  it('a stopped day is left alone, and putting it back after the job mails the preview', async () => {
    await w.addReader('en@example.com'); await on(); w.at(`${DAY}T02:00:00Z`); await mine(); await day({ action: 'skip' })
    w.at(`${DAY}T09:05:00Z`); expect((await generate()).body.reason).toBe('skipped'); expect(owner()).toEqual([])
    w.at(`${DAY}T10:30:00Z`); expect((await day({ action: 'unskip' })).body).toMatchObject({ willSend: true, previewTo: 'owner@example.com' })
    w.at(`${DAY}T11:05:00Z`); await w.runSend(); expect(to('en@example.com')).toHaveLength(1)
  })
  it.each([['stopped', `UPDATE drafts SET skipped_at=now()`, /You stopped this day/], ['sending off', `UPDATE settings SET value='false' WHERE key='autosend_enabled'`, /sending is off/], ['no send day', `UPDATE settings SET value='weekly' WHERE key='schedule_frequency'`, /not a send day/]])('a preview you ask for says so: %s', async (_n, change, says) => {
    await w.readyIssue(DAY, { zh: false }); await w.sql(change); w.at(`${DAY}T08:00:00Z`); await day({ action: 'email' })
    expect(owner()[0].html).toMatch(says); expect(owner()[0].html).not.toMatch(/goes to subscribers|Skip this send/)
  })
  it('an AI draft queued after the preview job is mailed to you, so it is not held', async () => {
    await w.addReader('en@example.com'); await on(); w.at(`${DAY}T10:00:00Z`)
    const { POST } = await import('@/app/api/drafts/queue/route')
    expect((await read(await POST(w.post('/x', { subject: 'Rates', bodyMarkdown: w.BODY }, { authorization: `Bearer ${w.CRON}` })))).body).toMatchObject({ ok: true, previewTo: 'owner@example.com' })
    w.at(`${DAY}T11:05:00Z`); await w.runSend(); expect(to('en@example.com')).toHaveLength(1)
  })
  it('you save while a preview of the old text is on its way: yours is previewed too', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T08:00:00Z`)
    const real = globalThis.fetch; let once = true
    vi.stubGlobal('fetch', async (u: RequestInfo | URL, i?: RequestInit) => { const r = await real(u, i); if (String(u).endsWith('/emails') && once) { once = false; await mine() } return r })
    await day({ action: 'email' }); w.at(`${DAY}T09:05:00Z`); await generate(); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(owner().at(-1)!.subject).toContain('Mine'); expect(to('en@example.com').map(m => m.subject)).toEqual(['Mine'])
  })
  it('the last failed run does not promise another', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY, { zh: false }); w.resend.plan = ({ path }) => path.endsWith('/batch') ? { status: 403, body: { statusCode: 403, name: 'x', message: 'x' } } : null
    w.at(`${DAY}T12:05:00Z`); await w.runSend(); expect(owner().at(-1)!.html).toContain('next run this morning')
    w.at(`${DAY}T13:05:00Z`); await w.runSend(); expect(owner().at(-1)!.html).toMatch(/last run of the morning/)
  })
})
