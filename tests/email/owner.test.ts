// What the owner is told after a morning that went wrong, and what can still be
// put right: every sentence has to be true, and every button has to exist.
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', NEXT = '2026-07-16', OWNER = 'owner@example.com'
const read = async (r: Response) => ({ status: r.status, body: await r.json() })
const post = async (load: () => Promise<{ POST: (r: Request) => Promise<Response> }>, b: object) => read(await (await load()).POST(w.post('/x', b)))
const save = (b: object) => post(() => import('@/app/api/drafts/route'), { language: 'en', writtenBy: 'owner', ...b })
const send = (b: object) => post(() => import('@/app/api/send/route'), b)
const retry = (b: object = { issueDate: DAY }) => post(() => import('@/app/api/send/retry/route'), b)
const day = (b: object) => post(() => import('@/app/api/preview/route'), { date: DAY, ...b })
const fix = (b: object) => post(() => import('@/app/api/history/fix/route'), { issueDate: DAY, language: 'en', base: null, ...b })
const open = async (q: string) => { const { GET } = await import('@/app/api/drafts/day/route'); return (await read(await GET(w.get(`/x?${q}`)))).body }
const generate = async () => { const { GET } = await import('@/app/api/cron/generate/route'); return read(await GET(w.cronGet('/api/cron/generate'))) }
const run = async (time: string, date = DAY) => { w.at(`${date}T${time}:00Z`); return w.runSend() }
const mails = () => w.resend.mails.filter(m => !m.to.includes(OWNER)), owner = () => w.resend.to(OWNER)
const refuse = () => { w.resend.plan = ({ path }) => path.endsWith('/batch') ? { status: 403, body: { statusCode: 403, name: 'validation_error', message: 'The domain is not verified' } } : null }
const lose = () => { w.resend.plan = ({ path }) => path.endsWith('/batch') ? 'lost-reply' : null }
const draft = async (language = 'en') => (await w.sql<{ id: number; updated_at: Date }>(`SELECT id, updated_at FROM drafts WHERE language = $1 ORDER BY id`, [language])).map(d => ({ id: d.id, base: new Date(d.updated_at).toISOString() }))[0]
/** What Today shows, from what the API says. */
const today = async () => {
  const { GET } = await import('@/app/api/preview/route'), history = await import('@/app/api/history/route'), who = await import('@/app/api/deliveries/route'), m = await import('@/lib/morning')
  const { items } = (await read(await GET())).body, own = (await read(await history.GET(w.get('/x')))).body.today, got = own && (await read(await who.GET(w.get(`/x?id=${own.id}`)))).body
  return m.morning({ now: new Date(), settings: { autosend_enabled: 'true', schedule_frequency: 'daily' }, items, latest: own && { ...own, without: m.without?.(got.counts) } })
}

describe('1. a list whose “state” says who left', () => {
  const sheet = async (text: string) => (await import('@/lib/import-rows')).openSheet(new TextEncoder().encode(text))
  it.each(['cancelled', 'Canceled', 'inactive', 'removed', 'left', 'deleted', 'expired', 'lapsed', '已取消', '已退订', '停用'])('%s beside active keeps that person off', async word => {
    const s = await sheet(`email,state\na@example.com,active\nb@example.com,${word}\n`)
    expect(s.rows[0].status).toBe('active'); expect(s.rows[1].status).not.toBe('active')
  })
  it('a province is not a status, and a tag that says “left” is not about the list', async () => {
    const s = await sheet('email,state,tags\na@example.com,ON,left\nb@example.com,Ontario,vip\nc@example.com,NY,\n')
    expect(s.rows.map(r => r.status)).toEqual(['active', 'active', 'active']); expect(s.problems).toEqual([]); expect(s.few).toEqual([{ name: 'state', values: ['ON', 'Ontario', 'NY'] }, { name: 'tags', values: ['left', 'vip'] }])
  })
  it('a column nobody understood is named with what is in it, unless that is eight things or more', async () => {
    const s = await sheet(`email,standing,city\n${Array.from({ length: 8 }, (_, i) => `r${i}@example.com,${i ? 'here' : 'quit'},City ${i}`).join('\n')}\n`)
    expect(s.unused).toEqual(['standing', 'city']); expect(s.few).toEqual([{ name: 'standing', values: ['quit', 'here'] }])
  })
  it('what the check tells the owner to do works', async () => {
    expect((await sheet('email,unsubscribed\na@example.com,yes\nb@example.com,\n')).rows.map(r => r.status)).toEqual(['unsubscribed', 'active'])
    expect((await sheet('email,unsubscribed\na@example.com,active\nb@example.com,cancelled\n')).rows.map(r => r.status)).toEqual(['active', 'unsubscribed'])
  })
})

describe('2. “Send to those who missed it” after a correction', () => {
  const FIXED = w.BODY.replace('January 27', 'January 28')
  const correct = async () => { const d = await draft(); expect((await save({ ...d, writtenBy: 'ai', subject: 'Rates went up again', bodyMarkdown: FIXED })).status).toBe(200) }
  it('nobody has it yet: they get the text as it is saved now', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); refuse(); await run('13:05'); w.resend.plan = null; await correct()
    expect((await retry()).body).toMatchObject({ sentNow: 3, older: false }); expect(mails().map(m => m.subject)).toEqual(Array(3).fill('Rates went up again')); expect(mails()[0].html).toContain('January 28')
  })
  it('somebody has it: the others get the same one, and the answer says so', async () => {
    await w.addReaders(150); await w.readyIssue(DAY, { zh: false }); let n = 0
    w.resend.plan = ({ path }) => path.endsWith('/batch') && n++ ? { status: 429, body: { statusCode: 429, name: 'daily_quota_exceeded', message: 'x' } } : null
    await run('13:05'); w.resend.plan = null; await w.sql(`UPDATE drafts SET body_markdown = $1`, [FIXED])
    expect((await retry()).body).toMatchObject({ sentNow: 50, older: true }); expect(mails()).toHaveLength(150); expect(mails().some(m => m.html.includes('January 28'))).toBe(false)
  })
  it('an answer that got lost counts as somebody, and an extra issue with no day is corrected too', async () => {
    await w.addReaders(2); await w.readyIssue(DAY, { zh: false }); lose(); await run('11:05'); w.resend.plan = null; await w.sql(`UPDATE drafts SET body_markdown = $1`, [FIXED])
    await retry(); expect(mails()).toHaveLength(2); expect(mails()[0].html).toContain('January 27')
    w.at(`${NEXT}T15:00:00Z`); const extra = 'An extrra note about rents in Toronto. '.repeat(9), d = (await save({ subject: 'Note', bodyMarkdown: extra })).body
    refuse(); await send({ draftId: d.id, frequencies: ['daily'], languages: ['en'] }); w.resend.plan = null
    const [{ id }] = await w.sql<{ id: number }>(`SELECT id FROM sent_emails WHERE issue_date IS NULL`); await save({ id: d.id, base: d.updatedAt, subject: 'Note', bodyMarkdown: extra.replaceAll('extrra', 'extra') })
    expect((await retry({ id })).body.sentNow).toBe(2); expect(mails().at(-1)!.html).toContain('An extra note')
  })
  it('an AI draft that replaced it and whose preview never came is not sent unseen', async () => {
    await w.addReaders(1); await w.readyIssue(DAY, { zh: false }); refuse(); await run('13:05'); w.resend.plan = null
    await w.sql(`UPDATE drafts SET subject = 'Another story', body_markdown = $1, preview_sent_at = NULL`, ['Machine text here. '.repeat(20)])
    expect((await retry()).body).toMatchObject({ sentNow: 1, older: true }); expect(mails()[0].subject).toBe('Rates went up')
  })
})

describe('3. a sent issue with a mistake in it', () => {
  const FIXED = w.BODY.replace('January 27', 'January 28')
  const out = async (zh = true) => { await w.addReaders(3); await w.readyIssue(DAY, { zh }); await run('11:05'); expect(mails()).toHaveLength(3) }
  it('the corrected copy with no date asks before it mails the same people again', async () => {
    await out(); w.at(`${DAY}T15:00:00Z`); const d = (await save({ subject: 'Rates went up', bodyMarkdown: FIXED })).body, now = { draftId: d.id, base: d.updatedAt, frequencies: ['daily'], languages: ['en'] }
    const before = { at: `${DAY}T11:05:00.000Z`, readers: 3, running: false }; expect((await open(`draft=${d.id}`)).before).toEqual(before)
    expect(await send(now)).toMatchObject({ status: 409, body: { code: 'went_out', before } }); expect(mails()).toHaveLength(3)
    expect((await send({ ...now, again: before.at })).body).toMatchObject({ sent: 3 })
  })
  it('so does one saved for another day, once', async () => {
    await out(); w.at(`${DAY}T15:00:00Z`); const copy = { subject: 'Rates went up', bodyMarkdown: FIXED, issueDate: NEXT }, no = await save(copy)
    expect(no).toMatchObject({ status: 409, body: { code: 'went_out' } }); const yes = await save({ ...copy, again: no.body.before.at }); expect(yes.status).toBe(201)
    expect((await save(copy)).status).toBe(200) // the answer got lost
    expect((await save({ id: yes.body.id, base: yes.body.updatedAt, ...copy, bodyMarkdown: `${FIXED} More.` })).status).toBe(200)
  })
  it('another story, one that nobody got, and one from last month don’t ask', async () => {
    await out(); w.at(`${DAY}T15:00:00Z`); expect((await open(`draft=${(await save({ subject: 'Rents', bodyMarkdown: 'My own piece about rents in Toronto. '.repeat(12) })).body.id}`)).before).toBeNull()
    const d = (await save({ subject: 'x', bodyMarkdown: FIXED })).body; w.at('2026-08-15T15:00:00Z'); expect((await open(`draft=${d.id}`)).before).toBeNull()
    w.at(`${DAY}T15:00:00Z`); await w.sql(`UPDATE sent_emails SET status = 'failed', recipient_count = 0`); await w.sql(`UPDATE deliveries SET status = 'failed'`); expect((await open(`draft=${d.id}`)).before).toBeNull()
  })
  it('“Fix it on the site” changes both pages and mails nobody, and what was mailed stays on record', async () => {
    await out(); w.at(`${DAY}T15:00:00Z`); const { site } = await open(`date=${DAY}`); expect(site).toMatchObject({ subject: 'Rates went up', at: null })
    const calls = w.resend.calls.length, zh = w.BODY_ZH.replace('1月27日', '1月28日')
    expect((await fix({ subject: 'Rates rose', previewText: 'P', bodyMarkdown: FIXED, base: site.at })).status).toBe(200); expect((await fix({ language: 'zh', subject: '加息', bodyMarkdown: zh })).status).toBe(200)
    const { dailyIssue } = await import('@/lib/archive'), page = await dailyIssue('rates-went-up')
    expect(page).toMatchObject({ slug: 'rates-went-up', subject: 'Rates rose', previewText: 'P', body: expect.stringContaining('January 28'), bodyHtml: expect.stringContaining('January 28'), subjectZh: '加息', bodyZh: expect.stringContaining('1月28日') })
    expect(await open(`date=${DAY}&language=zh`)).toMatchObject({ site: { subject: '加息', bodyMarkdown: zh } })
    expect(w.resend.calls).toHaveLength(calls); expect((await w.sql(`SELECT subject, body_markdown FROM sent_emails`))[0]).toEqual({ subject: 'Rates went up', body_markdown: w.BODY.trim() })
    // So the text they have is still known, and the job has nothing to do.
    expect((await send({ subject: 'Rates went up', bodyMarkdown: w.BODY, frequencies: ['daily'], languages: ['en'] })).status).toBe(400); await run('12:05'); expect(mails()).toHaveLength(3)
  })
  it('a page changed on another device since is not written over, and the same words twice are fine', async () => {
    await out(false); w.at(`${DAY}T15:00:00Z`); const words = { subject: 'Rates rose', bodyMarkdown: FIXED }
    expect((await fix(words)).status).toBe(200); expect((await fix(words)).status).toBe(200); expect(await fix({ ...words, subject: 'Older' })).toMatchObject({ status: 409, body: { code: 'changed' } })
    const { site } = await open(`date=${DAY}`); w.at(`${DAY}T15:01:00Z`); expect((await fix({ ...words, subject: 'Newer', base: site.at })).status).toBe(200)
  })
  it('no text, no issue that day, or one that is off the site: nothing changes', async () => {
    expect((await fix({ subject: 'x', bodyMarkdown: 'y' })).status).toBe(409); await out(); expect((await fix({ subject: 'x', bodyMarkdown: ' ' })).status).toBe(400)
    await (await import('@/app/api/history/archive-all/route')).POST(); expect((await fix({ subject: 'x', bodyMarkdown: 'y' })).status).toBe(409); expect((await open(`date=${DAY}`)).site).toBeNull()
  })
})

describe('4. one refused address', () => {
  const morning = async () => { await w.addReaders(5); await w.readyIssue(DAY, { zh: false }); w.resend.rejectAddresses.add('r3@example.com'); for (const t of ['11:05', '12:05', '13:05']) await run(t) }
  it('is told once, with what ends it, and the next morning isn’t a missed day', async () => {
    await morning(); expect(owner()).toHaveLength(1); const { subject, text } = owner()[0]
    expect(subject).toContain('1 address was refused'); expect(text).toMatch(/reached 4 readers.*refused 1 address.*Readers/); expect(text).toContain('Invalid `to` field'); expect(text).not.toMatch(/out of time|next run/)
    const m = await today(); expect([m.title, m.line]).toEqual(['It’s out', expect.stringMatching(/refused one address.*Readers/)])
    w.at(`${NEXT}T09:05:00Z`); await w.readyIssue(NEXT, { zh: false, subject: 'New', body: 'Another story. '.repeat(20) }); await generate(); expect(owner().filter(x => /missed/.test(x.subject))).toEqual([])
  })
  it.each(['unsubscribed', 'erased'])('%s in Readers: the issue is done', async how => {
    await morning(); const { PATCH, DELETE } = await import('@/app/api/subscribers/[id]/route'), [{ id }] = await w.sql<{ id: number }>(`SELECT id FROM subscribers WHERE email = 'r3@example.com'`), at = { params: Promise.resolve({ id: String(id) }) }
    if (how === 'erased') await DELETE(w.get('/x'), at); else await PATCH(new Request('http://x', { method: 'PATCH', body: '{"status":"unsubscribed"}' }), at)
    expect((await today()).state).toBe('out'); expect((await w.sql(`SELECT status FROM sent_emails`))[0]).toEqual({ status: 'sent' })
  })
  it('a run that did try somebody still tells, and readers who are waiting are still promised the next run', async () => {
    await w.addReaders(150); await w.readyIssue(DAY, { zh: false }); w.resend.rejectAddresses.add('r3@example.com'); let n = 0
    w.resend.plan = ({ path }) => path.endsWith('/batch') && n++ ? { status: 429, body: { statusCode: 429, name: 'daily_quota_exceeded', message: 'x' } } : null
    await run('11:05'); expect(owner()[0].text).toMatch(/50 readers did not get it.*refused 1 address/); expect(owner()[0].text).toContain('next run this morning'); expect((await today()).line).toMatch(/next run tries them again/)
    // The same trouble with the same numbers is said again only by the last run.
    await run('12:05'); expect(owner()).toHaveLength(1); await run('13:05'); expect(owner()).toHaveLength(2); expect(owner()[1].text).toMatch(/last run of the morning.*"Hold to send to the 51 who missed it"/)
  })
})

describe('5. a morning that was missed', () => {
  const missed = async () => { await w.addReaders(2); await w.addReader('zh@example.com', { language: 'zh' }); await w.readyIssue(DAY); w.at(`${NEXT}T09:05:00Z`); await generate(); w.at(`${NEXT}T14:30:00Z`) }
  it('the mail leads to a page that can send it, and it goes out once as that day’s issue, in both editions', async () => {
    await missed(); expect(owner()[0].text).toMatch(new RegExp(`${w.BASE}/compose/en\\?date=${DAY}.*Send now.*another day`))
    const o = await open(`date=${DAY}`), { GET } = await import('@/app/api/send/route'); expect(o).toMatchObject({ sent: null, before: null, draft: { issueDate: DAY } }); expect((await read(await GET(w.get(`/x?date=${DAY}`)))).body).toEqual({ readers: 3 })
    expect((await send({ draftId: o.draft.id, base: o.draft.updatedAt })).body).toMatchObject({ sent: 3 }); expect((await send({ draftId: o.draft.id })).body).toMatchObject({ alreadySent: true }); expect(mails()).toHaveLength(3); expect(w.resend.to('zh@example.com')[0].subject).toBe('加息了')
    expect((await w.sql(`SELECT issue_date, status FROM sent_emails`))).toEqual([{ issue_date: DAY, status: 'sent' }]); expect((await today()).state).not.toBe('out')
  })
  it('a correction on the way out is saved, a plain save still says the morning is over', async () => {
    await missed(); const d = await draft(), words = { ...d, subject: 'Fixed', bodyMarkdown: `${w.BODY} More.`, issueDate: DAY }
    expect((await save(words)).body.code).toBe('day_past'); const saved = await save({ ...words, preview: false }); expect(saved.status).toBe(200)
    await send({ draftId: d.id, base: saved.body.updatedAt }); expect(mails()[0].subject).toBe('Fixed')
  })
  it('it went out on another day since: that takes a yes', async () => {
    await missed(); const d = await draft(); await save({ subject: 'Rates went up', bodyMarkdown: `${w.BODY} More.`, issueDate: NEXT }); const [{ id }] = await w.sql<{ id: number }>(`SELECT id FROM drafts WHERE issue_date = '${NEXT}'`); await send({ draftId: id }); expect(mails()).toHaveLength(3)
    const no = await send({ draftId: d.id }); expect(no).toMatchObject({ status: 409, body: { code: 'went_out' } }); expect(mails()).toHaveLength(3); expect((await open(`date=${DAY}`)).before).toMatchObject({ readers: 3 })
  })
  it('a day that is still to come can’t be sent by hand, and nothing old goes out by itself', async () => {
    await missed(); await run('11:05', '2026-07-17'); expect(mails()).toEqual([]); w.at(`${DAY}T01:00:00Z`); expect((await send({ draftId: (await draft()).id })).status).toBe(400)
  })
})

describe('6. the mail service took it and every answer was lost', () => {
  const lost = async () => { await w.addReaders(5); await w.readyIssue(DAY, { zh: false }); lose() }
  it('nobody says “reached 0” or “nothing goes out”', async () => {
    await lost(); expect((await run('11:05')).body).toMatchObject({ sent: 0, missed: 0, unknown: 5 }); expect(mails()).toHaveLength(5)
    expect(owner()[0].subject).toContain('No answer'); expect(owner()[0].text).toMatch(/5 readers.*may have it/); expect(owner()[0].text).not.toMatch(/reached 0|did not get it/)
    let m = await today(); expect([m.title, m.line]).toEqual(['It may be out', expect.stringMatching(/5 readers may have it already. The next run asks again/)])
    await day({ action: 'skip' }); m = await today(); expect([m.state, m.line]).toEqual(['skipped', expect.stringMatching(/5 readers may have it already/)]); expect(m.line).not.toContain('Nothing goes out')
    await day({ action: 'unskip' }); w.resend.plan = null; await run('12:05'); expect(mails()).toHaveLength(5); expect((await today()).state).toBe('out')
  })
  it('nor does Send now, and pressing again mails nobody twice', async () => {
    await lost(); w.at(`${DAY}T14:30:00Z`); const { id } = await draft(), r = await send({ draftId: id })
    expect(r).toMatchObject({ status: 502, body: { unknown: 5, missed: 0, error: expect.stringMatching(/^No answer came back.*5 readers may have it/) } })
    w.resend.plan = null; expect((await send({ draftId: id })).body).toMatchObject({ sent: 5 }); expect(mails()).toHaveLength(5)
  })
  it('nor does the next morning', async () => {
    await lost(); for (const t of ['11:05', '12:05', '13:05']) await run(t); w.at(`${NEXT}T09:05:00Z`); await generate()
    const m = owner().find(x => x.subject.includes(`whether ${DAY} arrived`))!; expect(m.text).toMatch(/5 readers may have it or not/); expect(owner().filter(x => /was missed/.test(x.subject))).toEqual([]); expect(mails()).toHaveLength(5)
  })
})

describe('7. back to the old version for a day, and forward again', () => {
  const restart = async () => { vi.resetModules(); await (await import('@/lib/ensure-schema')).ensureSchema() }
  it('the Chinese edition the old version sent is on the site', async () => {
    await w.sql(`INSERT INTO drafts (subject, body_markdown, language, issue_date) VALUES ('En', $1, 'en', $2), ('中', $3, 'zh', $2)`, [w.BODY, DAY, w.BODY_ZH])
    await w.sql(`INSERT INTO sent_emails (subject, body_markdown, slug, issue_date, recipient_count) VALUES ('En', $1, 'en', $2, 5)`, [w.BODY, DAY]); await restart()
    expect(await (await import('@/lib/archive')).dailyIssue('en')).toMatchObject({ hasZh: true, subjectZh: '中' })
  })
  it('one this version sent without Chinese, because it is for another story, stays that way', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY); await w.sql(`UPDATE drafts SET made_for = 'Something else entirely, in many words.' WHERE language = 'zh'`); await run('11:05')
    await w.readyIssue(NEXT, { subject: 'Nobody', body: 'Another story. '.repeat(20) }); await w.sql(`UPDATE drafts SET made_for = 'x' WHERE language = 'zh'`); await w.sql(`DELETE FROM subscribers`); await run('11:05', NEXT)
    await restart(); expect(await w.sql(`SELECT subject_zh FROM sent_emails`)).toEqual([{ subject_zh: null }, { subject_zh: null }])
  })
  it('the old version’s jobs count as jobs, and what the owner does by hand doesn’t', async () => {
    const warned = async () => { const { GET } = await import('@/app/api/preview/route'); return (await read(await GET())).body.warnings.some((x: { key: string }) => x.key === 'JOBS') }
    await w.setting('autosend_enabled', 'true'); await w.setting('schedule_frequency', 'daily'); await w.setting('job_ran_at', '2026-07-10T11:00:00Z'); w.at(`${DAY}T20:00:00Z`)
    const log = (job: string, message: string) => w.sql(`INSERT INTO send_log (job, status, message, created_at) VALUES ($1, 'ok', $2, '${DAY} 11:05')`, [job, message])
    for (const [job, message] of [['send', 'Sent "x" from Write: 3 readers have it'], ['send', 'Sent "x" to 3 who missed it'], ['generate', 'Preview re-sent to a@example.com from the dashboard'], ['generate', 'Saved this morning, preview sent to a@example.com'], ['generate', 'Queue commit picked up, preview sent to a@example.com']]) await log(job, message)
    expect(await warned()).toBe(true); await log('send', 'Sent "x" to 5 subscribers (4 en, 1 zh; daily readers)'); expect(await warned()).toBe(false)
  })
})

it('8. a day when every run was refused: the next mail says that nobody got it, and why', async () => {
  await w.addReaders(5); await w.readyIssue(DAY, { zh: false }); refuse(); for (const t of ['11:05', '12:05', '13:05']) await run(t); w.at(`${NEXT}T09:05:00Z`); await generate()
  const m = owner().find(x => x.subject.includes(`${DAY} was missed`))!; expect(m.text).toMatch(/nobody got "Rates went up".*domain is not verified/); expect(m.text).not.toContain('some readers')
})
