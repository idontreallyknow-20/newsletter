// After a morning that went half right: which text goes out, which address is
// tried again, how often the owner hears it, and what an old list says.
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', NEXT = '2026-07-16', OWNER = 'owner@example.com', FIXED = w.BODY.replace('January 27', 'January 28')
const read = async (r: Response) => ({ status: r.status, body: await r.json() })
const post = async (load: () => Promise<{ POST: (r: Request) => Promise<Response> }>, b: object) => read(await (await load()).POST(w.post('/x', b)))
const save = (b: object) => post(() => import('@/app/api/drafts/route'), { language: 'en', writtenBy: 'owner', ...b })
const send = (b: object) => post(() => import('@/app/api/send/route'), b)
const retry = (b: object = { issueDate: DAY }) => post(() => import('@/app/api/send/retry/route'), b)
const fix = (b: object) => post(() => import('@/app/api/history/fix/route'), { issueDate: DAY, language: 'en', base: null, ...b })
const open = async (q: string) => { const { GET } = await import('@/app/api/drafts/day/route'); return (await read(await GET(w.get(`/x?${q}`)))).body }
const people = async () => { const { GET } = await import('@/app/api/subscribers/route'); return (await read(await GET(w.get('/x')))).body.subscribers as { id: number; email: string; refusedAt: string | null }[] }
const counts = async () => { const { GET } = await import('@/app/api/deliveries/route'); return (await read(await GET(w.get(`/x?issueDate=${DAY}`)))).body.counts }
const generate = async (date: string) => { w.at(`${date}T09:05:00Z`); const { GET } = await import('@/app/api/cron/generate/route'); await GET(w.cronGet('/api/cron/generate')) }
const run = async (time: string, date = DAY) => { w.at(`${date}T${time}:00Z`); return w.runSend() }
const mails = () => w.resend.mails.filter(m => !m.to.includes(OWNER)), owner = () => w.resend.to(OWNER)
const lose = () => { w.resend.plan = ({ path }) => path.endsWith('/batch') ? 'lost-reply' : null }
const refuse = (message = 'The domain is not verified') => { w.resend.plan = ({ path }) => path.endsWith('/batch') ? { status: 403, body: { statusCode: 403, name: 'validation_error', message } } : null }
/** The first batch goes, the others are out of quota. */
const half = () => { let n = 0; w.resend.plan = ({ path }) => path.endsWith('/batch') && n++ ? { status: 429, body: { statusCode: 429, name: 'daily_quota_exceeded', message: 'quota' } } : null }
const draft = async () => (await w.sql<{ id: number; updated_at: Date }>(`SELECT id, updated_at FROM drafts WHERE language = 'en' ORDER BY id`)).map(d => ({ id: d.id, base: new Date(d.updated_at).toISOString() }))[0]

describe('1. a correction after every answer was lost', () => {
  const lost = async () => { await w.addReaders(5); await w.readyIssue(DAY, { zh: false }); lose(); await run('11:05') }
  const words = { subject: 'Rates went up', previewText: 'Preview', bodyMarkdown: FIXED }
  it('Write says how many may have it, and the save is refused and not dropped', async () => {
    await lost(); expect(await open(`date=${DAY}`)).toMatchObject({ sent: { status: 'failed', maybe: 5 }, site: { subject: 'Rates went up', at: null } })
    const calls = w.resend.calls.length, no = await save({ ...await draft(), ...words, writtenBy: 'ai' })
    expect(no).toMatchObject({ status: 409, body: { code: 'day_sent', error: expect.stringContaining('may have the issue'), next: NEXT } }); expect(w.resend.calls).toHaveLength(calls)
    expect((await save({ issueDate: DAY, language: 'zh', subject: '加息了', bodyMarkdown: w.BODY_ZH })).body.code).toBe('day_sent')
    expect((await open('language=en')).date).toBe(NEXT)
  })
  it('“Fix it on the site” takes it, and the page has it once the issue is known to be out', async () => {
    await lost(); expect((await fix(words)).status).toBe(200); const { dailyIssue } = await import('@/lib/archive'); expect(await dailyIssue('rates-went-up')).toBeNull()
    w.resend.plan = null; await run('12:05'); expect((await dailyIssue('rates-went-up'))!.body).toContain('January 28')
    expect(mails()).toHaveLength(5); expect(mails().every(m => m.html.includes('January 27'))).toBe(true)
  })
  it('text that was saved all the same: nobody gets it, no preview of it promises a send, and the owner hears it once', async () => {
    await lost(); await w.sql(`UPDATE drafts SET body_markdown = $1, preview_sent_at = NULL`, ['Another story altogether. '.repeat(20)]); await run('12:05'); w.resend.plan = null; await run('13:05')
    expect(mails()).toHaveLength(5); expect(new Set(mails().map(m => m.html.includes('January 27')))).toEqual(new Set([true])); expect(owner().filter(m => m.subject.startsWith('[Preview'))).toEqual([])
    const told = owner().filter(m => m.subject.includes('weren\'t mailed')); expect(told).toHaveLength(1); expect(told[0].text).toMatch(/Fix it on the site[^]*Another story altogether/)
    expect((await w.sql<{ message: string }>(`SELECT message FROM send_log ORDER BY id DESC LIMIT 1`))[0].message).toContain('saved since was not used')
  })
  it('nothing was changed: nothing is said about it. Nobody has it: the save works, and that text goes out', async () => {
    await lost(); w.resend.plan = null; await run('12:05'); expect(owner().map(m => m.subject)).toEqual([`[Daily Brief] No answer about ${DAY}`])
    await w.sql(`TRUNCATE drafts, sent_emails, deliveries`); w.resend.reset(); await w.readyIssue(DAY, { zh: false }); refuse(); await run('11:05'); w.resend.plan = null
    expect((await save({ ...await draft(), ...words, writtenBy: 'ai' })).status).toBe(200); await run('12:05'); expect(mails()).toHaveLength(5); expect(mails()[0].html).toContain('January 28')
  })
  it('while a run is asking, the save is refused too', async () => {
    await lost(); const d = await draft(); let answer: Promise<{ status: number }> | undefined
    w.resend.plan = ({ path }) => { if (path.endsWith('/batch')) answer ??= save({ ...d, ...words, writtenBy: 'ai' }) }
    await run('12:05'); expect((await answer!).status).toBe(409); expect(mails()).toHaveLength(5)
  })
})

it('2. sent to those who missed it after “Fix it on the site”: the answer says they got the old text', async () => {
  await w.addReaders(150); await w.readyIssue(DAY); half(); await run('13:05'); w.resend.plan = null
  expect((await fix({ subject: 'Rates went up', previewText: 'Preview', bodyMarkdown: FIXED })).status).toBe(200)
  expect((await retry()).body).toMatchObject({ sentNow: 50, older: true }); expect(mails().some(m => m.html.includes('January 28'))).toBe(false)
  expect((await retry()).body).toMatchObject({ sentNow: 0, older: false })
})

describe('3. an address the mail service refuses', () => {
  const morning = async (date: string, body = w.BODY) => { await w.readyIssue(date, { zh: false, body }); await generate(date); for (const t of ['11:05', '12:05', '13:05']) await run(t, date) }
  const tries = () => w.resend.calls.filter(c => c.path.endsWith('/batch')).length
  it('is named to the owner and marked in Readers, and the next mornings neither try it nor tell again', async () => {
    await w.addReaders(3); w.resend.rejectAddresses.add('r2@example.com'); await morning(DAY)
    expect(owner()).toHaveLength(1); expect(owner()[0].text).toMatch(/refused 1 address: r2@example\.com\..*add the right one/)
    expect((await people()).map(p => [p.email, p.refusedAt])).toEqual(expect.arrayContaining([['r1@example.com', null], ['r2@example.com', `${DAY}T11:05:00.000Z`]]))
    expect(JSON.stringify(await w.sql(`SELECT * FROM send_log`))).not.toContain('r2@example')
    await morning(NEXT, `${w.BODY} Thursday.`); await morning('2026-07-17', `${w.BODY} Friday.`)
    expect(owner()).toHaveLength(1); expect(tries()).toBe(3); expect(mails()).toHaveLength(6); expect((await w.sql(`SELECT status FROM sent_emails ORDER BY id`)).map(r => r.status)).toEqual(['partial', 'sent', 'sent'])
    w.at('2026-07-18T10:00:00Z'); const { GET } = await import('@/app/api/send/route'); expect((await read(await GET(w.get('/x?date=today')))).body).toEqual({ readers: 2 })
  })
  it('the right one added instead gets the next issue, and one that works after all is back', async () => {
    await w.addReaders(3); w.resend.rejectAddresses.add('r2@example.com').add('r3@example.com'); await morning(DAY); w.resend.rejectAddresses.delete('r3@example.com')
    const { PATCH } = await import('@/app/api/subscribers/[id]/route'), { id } = (await people()).find(p => p.email === 'r2@example.com')!
    await PATCH(new Request('http://x', { method: 'PATCH', body: '{"status":"unsubscribed"}' }), { params: Promise.resolve({ id: String(id) }) }); await post(() => import('@/app/api/subscribers/route'), { email: 'right@example.com', frequency: 'daily' })
    w.at(`${DAY}T15:00:00Z`); expect((await retry()).body).toMatchObject({ sentNow: 1, missed: 0 }); expect((await people()).every(p => !p.refusedAt || p.email === 'r2@example.com')).toBe(true)
    await morning(NEXT, `${w.BODY} Thursday.`); expect(mails().slice(2).map(m => m.to[0]).sort()).toEqual(['r1@example.com', 'r3@example.com', 'right@example.com'])
  })
  it('a refusal of something else in the mail leaves nobody out the next day', async () => {
    await w.addReaders(2); await w.readyIssue(DAY, { zh: false }); await run('11:05'); await w.sql(`UPDATE deliveries SET status = 'failed', retryable = false, error = 'Invalid \`from\` field. The email address needs to follow the format.'`)
    await morning(NEXT, `${w.BODY} Thursday.`); expect(mails()).toHaveLength(4)
  })
  const refuseEach = (message: string, only?: string) => {
    const f = globalThis.fetch
    vi.stubGlobal('fetch', async (u: string, i: RequestInit) => {
      if (!String(u).endsWith('/emails/batch')) return f(u, i)
      const list = JSON.parse(String(i.body)) as { to: string[] }[], bad = list.flatMap((m, index) => !only || m.to[0] === only ? [{ index, message }] : [])
      return new Response(JSON.stringify({ data: list.slice(bad.length).map((_, n) => ({ id: `x${n}` })), errors: bad }), { status: 200, headers: { 'content-type': 'application/json' } })
    })
    return () => vi.stubGlobal('fetch', f)
  }
  it('every mail in a batch refused for the sender: nobody is blamed or named, and the next run reaches them once', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); const fixed = refuseEach('Invalid `from` field. The email address needs to follow the `email@example.com` or `Name <email@example.com>` format.')
    expect((await run('11:05')).body).toMatchObject({ sent: 0, missed: 3, refused: 0 }); expect(owner()[0].subject).toBe(`[Daily Brief] Send failed for ${DAY}`); expect(owner()[0].text).toMatch(/3 readers did not get it[^]*Invalid `from` field[^]*next run this morning/); expect(owner()[0].text).not.toMatch(/refused|r1@/)
    expect((await people()).every(p => !p.refusedAt)).toBe(true); fixed(); await run('12:05'); await run('13:05'); expect(mails().map(m => m.to[0]).sort()).toEqual(['r1@example.com', 'r2@example.com', 'r3@example.com'])
  })
  it.each([['from the run before', '12:05'], ['in the same run', '11:05']])('the same after a try nobody answered, %s: they may have it, so the key stays and nobody gets it twice', async (_, at) => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); let n = 0
    const each = (m: unknown[]) => ({ status: 200, body: { data: [], errors: m.map((_, index) => ({ index, message: 'Invalid `from` field.' })) } })
    w.resend.plan = ({ path, mails: m }) => !path.endsWith('/batch') ? null : at === '12:05' || !n++ ? 'lost-reply' : each(m); await run('11:05')
    if (at === '12:05') { w.resend.plan = ({ path, mails: m }) => path.endsWith('/batch') ? each(m) : null; await run(at) }
    expect(await counts()).toMatchObject({ unknown: 3, asking: 3 }); expect(owner().at(-1)!.subject).toBe(`[Daily Brief] No answer about ${DAY}`)
    w.resend.plan = null; expect((await run('13:05')).body).toMatchObject({ sent: 3, missed: 0, unknown: 0 }); expect(mails()).toHaveLength(3)
  })
  it('pressing the button while nothing gets through doesn’t bring the same mail about a refused address again', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.resend.rejectAddresses.add('r2@example.com'); await run('12:05'); refuse(); await retry(); w.resend.plan = null; await run('13:05'); expect(owner()).toHaveLength(1)
  })
  it('an error that names `to` is final, for that one address', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); refuseEach('Invalid `to` field.', 'r2@example.com'); expect((await run('11:05')).body).toMatchObject({ sent: 2, missed: 1, refused: 1 }); expect((await run('12:05')).body).toMatchObject({ sentNow: 0 })
  })
  it('one who left and came back with the button in the mail has shown that the address works, and a refusal after that counts again', async () => {
    const { leave, acceptGrant } = await import('@/lib/readers'), marked = async () => (await people()).find(p => p.email === 'r2@example.com')!.refusedAt
    await w.addReaders(3); w.resend.rejectAddresses.add('r2@example.com'); await morning(DAY); expect(await marked()).toBeTruthy(); w.at(`${DAY}T15:00:00Z`)
    await leave('r2@example.com'); await acceptGrant({ email: 'r2@example.com', language: 'en', frequency: 'daily', purpose: 'return', exp: Date.now() + 60_000 }); await w.settle(); expect(await marked()).toBeNull()
    await morning(NEXT, `${w.BODY} Thursday.`); expect(await marked()).toBe(`${NEXT}T11:05:00.000Z`); const n = tries(); await morning('2026-07-17', `${w.BODY} Friday.`); expect(tries()).toBe(n + 1); expect(mails().filter(m => m.to[0] === 'r2@example.com')).toEqual([])
  })
  it('a refusal counts for the other spelling of the address, and an older confirmation doesn’t clear it', async () => {
    await w.addReaders(2); await w.sql(`UPDATE subscribers SET confirmed_at = '2026-01-01'`); w.resend.rejectAddresses.add('r2@example.com'); await morning(DAY); await w.sql(`UPDATE subscribers SET email = ' R2@Example.com' WHERE email = 'r2@example.com'`)
    await morning(NEXT, `${w.BODY} Thursday.`); expect(tries()).toBe(2); expect((await people()).filter(p => p.refusedAt)).toHaveLength(1)
  })
})

describe('4, 5. what a list says about language, pace and leaving', () => {
  const sheet = async (text: string, said?: Record<string, boolean>) => (await import('@/lib/import-rows')).openSheet(new TextEncoder().encode(text), said)
  const one = async (column: string, value: string) => (await sheet(`email,${column}\na@example.com,"${value}"\n`))
  it.each(['Simplified Chinese', 'Traditional Chinese', '简体中文', '繁體中文', 'Mandarin', 'Cantonese', '华语', '普通话', 'cn', 'zh-TW', 'zh_Hans_CN', 'ZH', 'Chinese (Simplified)', 'Chinese, Traditional', '中文版', '中文（繁體）', '粵語', '國語'])('%s is the Chinese edition', async v => { const s = await one('Language', v); expect([s.rows[0].language, s.problems]).toEqual(['zh', []]) })
  it.each(['en', 'English', 'en-CA', 'English (Canada)', '英文'])('%s is the English one', async v => { const s = await one('Language', v); expect([s.rows[0].language, s.problems]).toEqual(['en', []]) })
  it.each([['每天', 'daily'], ['每日', 'daily'], ['Every day', 'daily'], ['Every morning', 'daily'], ['DAILY', 'daily'], ['每周', 'weekly'], ['每週', 'weekly'], ['weekly', 'weekly'], ['Once a week', 'weekly'], ['both', 'both']])('%s is %s', async (v, pace) => {
    for (const column of ['Frequency', 'Email frequency', '频率']) { const s = await one(column, v); expect([s.rows[0].frequency, s.rows[0].status, s.problems]).toEqual([pace, 'active', []]) }
  })
  it('any other is listed with what it will be', async () => {
    const s = await sheet('email,language,frequency\na@example.com,French,Monthly\nb@example.com,English/Chinese,Weekdays\nc@example.com,Klingon,never\nd@example.com,,\n')
    expect(s.rows.map(r => [r.language, r.frequency, r.status])).toEqual([['en', 'weekly', 'active'], ['en', 'weekly', 'active'], ['en', 'weekly', 'unsubscribed'], ['en', 'weekly', 'active']])
    expect(s.problems).toEqual([expect.stringMatching(/language “French”, “English\/Chinese”, “Klingon”, so those people get the English edition/), expect.stringMatching(/frequency “Monthly”, “Weekdays”, so those people come in as weekly/)])
  })
  it('a pace beside a word for leaving is not a strange word', async () => { expect((await sheet('email,frequency\na@example.com,unsubscribed\nb@example.com,Every day\n')).rows.map(r => r.status)).toEqual(['unsubscribed', 'active']) })
  it.each(['Date left', 'Leave date', 'End date', 'Stopped', 'Quit', 'Remove', 'Removed', 'Banned', 'Exclude', 'No email', 'Do not email', '已退出', '是否退出', '退訂'])('something under “%s” means they left, and a no or nothing doesn’t', async column => {
    const s = await sheet(`email,${column}\na@example.com,2025-03-02\nb@example.com,yes\nc@example.com,no\nd@example.com,\ne@example.com,否\n`)
    expect(s.rows.map(r => r.status)).toEqual(['unsubscribed', 'unsubscribed', 'active', 'active', 'active']); expect(s.ask).toEqual([])
  })
  it('“unsub” in a note', async () => { expect((await sheet('email,notes\na@example.com,unsub\nb@example.com,"friend, unsub in May"\nc@example.com,never unsubbed\nd@example.com,sunsub fan\n')).rows.map(r => r.status)).toEqual(['unsubscribed', 'unsubscribed', 'active', 'active']) })
  const few = (column: string, value = '2025-03-02') => `email,${column}\na@example.com,${value}\nb@example.com,\nc@example.com,\n`
  it('a few dates under a name nobody knows: the owner is asked, and the answer counts', async () => {
    for (const v of ['2025-03-02', '3/2/2025', 'Mar 2 2025', '2-Mar-25', '2025年3月2日', '2025-03-02T10:00:00Z']) expect((await sheet(few('Last day', v))).ask).toEqual([{ name: 'Last day', people: 1 }])
    const s = await sheet(few('Last day')); expect([s.unused, s.few, s.rows[0].status]).toEqual([[], [], 'active'])
    const yes = await sheet(few('Last day'), { 'Last day': true }); expect(yes.ask).toEqual([]); expect(yes.rows.map(r => r.status)).toEqual(['unsubscribed', 'active', 'active'])
    const no = await sheet(few('Last day'), { 'Last day': false }); expect([no.ask, no.unused, no.rows[0].status]).toEqual([[], ['Last day'], 'active'])
  })
  it.each(['Start date', 'Joined', 'Date joined', 'Birthday', 'Created at', 'Last opened', '生日', 'Order date'])('“%s” is neither leaving nor a question', async column => { const s = await sheet(few(column)); expect([s.ask, s.rows[0].status, s.unused]).toEqual([[], 'active', [column]]) })
  it('numbers, and words with a date somewhere, are only listed', async () => {
    for (const v of ['3', '4.5', '416-555-1234', '203.0.113.9', 'May']) expect((await sheet(few('Extra', v))).ask).toEqual([])
    expect((await sheet('email,Extra\na@example.com,2025-03-02\nb@example.com,blue\nc@example.com,green\n')).ask).toEqual([])
  })
  it('dates for most people or for everyone, and one “unknown” between them, are asked about', async () => {
    const list = (...cells: string[]) => sheet(`email,Last day\n${cells.map((c, i) => `r${i}@example.com,${c}`).join('\n')}\n`)
    expect((await list('2025-03-02', '2025-03-02', '2025-03-02', '')).ask).toEqual([{ name: 'Last day', people: 3 }]); expect((await list('2025-03-02', '2025-04-02')).ask).toEqual([{ name: 'Last day', people: 2 }])
    expect((await list('2025-03-02', 'unknown', '', '')).ask).toEqual([{ name: 'Last day', people: 1 }])
    const yes = await sheet('email,Last day\na@example.com,2025-03-02\nb@example.com,unknown\nc@example.com,\n', { 'Last day': true }); expect(yes.rows.map(r => r.status)).toEqual(['unsubscribed', 'unsubscribed', 'active'])
  })
  it.each(['Left since', 'Stopped since', 'Off since', 'Unsubscribed since', 'Inactive since', 'Gone since', 'Not subscribed since', 'Not active'])('“%s” is a column about leaving', async column => { const s = await sheet(few(column)); expect([s.ask, s.rows.map(r => r.status)]).toEqual([[], ['unsubscribed', 'active', 'active']]) })
  it.each(['Withdrew since', 'Unregistered on', 'Expiry'])('“%s” is asked about', async column => { expect((await sheet(few(column))).ask).toEqual([{ name: column, people: 1 }]) })
  it.each(['Joined', 'Start date', 'Birthday', 'Created', 'Updated at', 'Timestamp', 'Member since', 'Since', 'Subscribed since', 'Registered'])('“%s” isn’t, also with a date for everyone', async column => {
    const s = await sheet(`email,${column}\na@example.com,2025-03-02\nb@example.com,2025-03-03\n`); expect([s.ask, s.rows.map(r => r.status)]).toEqual([[], ['active', 'active']])
  })
})

describe('6 to 9. what the owner is told', () => {
  it('readers who may have it are not counted as missed, and the button is the one on the screen', async () => {
    await w.addReaders(250); await w.readyIssue(DAY, { zh: false }); w.resend.rejectAddresses.add('r3@example.com'); w.resend.plan = ({ mails: m, path }) => path.endsWith('/batch') && m.some(x => x.to[0] === 'r150@example.com') ? 'lost-reply' : null
    await run('11:05'); expect(owner()[0].subject).toBe(`[Daily Brief] 1 reader missed ${DAY}`); expect(owner()[0].text).toMatch(/100 readers, so they may have it/); expect(owner()[0].text).toContain('press "Hold to send to the 1 who missed it"')
  })
  it('nobody is known to have missed it: “may have”, and “Hold to ask again”', async () => {
    await w.addReaders(150); await w.readyIssue(DAY, { zh: false }); w.resend.plan = ({ mails: m, path }) => path.endsWith('/batch') && m.length === 50 ? 'lost-reply' : null
    await run('11:05'); expect(owner()[0].subject).toBe(`[Daily Brief] 50 readers may have missed ${DAY}`); expect(owner()[0].text).toContain('"Hold to ask again"')
  })
  it('a batch whose key has expired is not one to ask about again', async () => {
    await w.addReaders(2); await w.readyIssue(DAY, { zh: false }); lose(); await run('13:05'); expect(await counts()).toMatchObject({ unknown: 2, asking: 2 })
    w.at(`${NEXT}T11:55:00Z`); expect((await counts()).asking).toBe(2); w.at(`${NEXT}T12:10:00Z`); expect(await counts()).toMatchObject({ unknown: 2, asking: 0 })
    await w.sql(`UPDATE deliveries SET status = 'sending'`); expect((await counts()).asking).toBe(0)
  })
  it('a domain refused all morning: once, again when the error or the numbers change, and by the last run', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); refuse(); await run('11:05'); await run('11:35'); expect(owner()).toHaveLength(1); expect(owner()[0].text).toContain('"Hold to send it now"')
    refuse('The key is not valid'); await run('12:05'); expect(owner()).toHaveLength(2); await w.sql(`UPDATE subscribers SET status = 'unsubscribed' WHERE email = 'r1@example.com'`); await run('12:35'); await run('12:40'); expect(owner()).toHaveLength(3)
    await run('13:05'); await run('13:10'); expect(owner()).toHaveLength(4); expect(owner()[3].text).toContain('last run of the morning')
  })
  it('an alert that was refused itself is tried again by the next run', async () => {
    await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.resend.plan = () => ({ status: 403, body: { statusCode: 403, name: 'validation_error', message: 'x' } }); await run('11:05'); expect(owner()).toEqual([])
    w.resend.plan = null; refuse('x'); await run('12:05'); expect(owner()).toHaveLength(1)
  })
})

describe('a database that fails while the owner is being told', () => {
  type Db = Record<string | symbol, unknown>
  const g = globalThis as unknown as { __emailDb: Db }
  /** One method of the database fails for as long as the work runs, but only once the readers have been mailed. */
  const broken = async (method: string, how: (...a: unknown[]) => unknown, work: () => Promise<{ status: number; body: Record<string, unknown> }>) => {
    const real = g.__emailDb
    g.__emailDb = new Proxy(real, { get: (t, k) => typeof t[k] !== 'function' ? t[k] : k === method && mails().length ? (...a: unknown[]) => how(...a) ?? (t[k] as (...a: unknown[]) => unknown).apply(t, a) : (t[k] as () => unknown).bind(t) })
    try { return await work() } finally { g.__emailDb = real }
  }
  const lostLink = () => Object.assign(Promise.reject(new Error('Connection terminated')), {}) as Promise<never>
  const chain = () => { const c: Record<string, unknown> = {}; for (const k of ['from', 'where', 'limit']) c[k] = () => c; c.orderBy = () => { const p = lostLink(); return Object.assign(p, { limit: () => p }) }; return c }
  const one = async () => { await w.addReaders(3); await w.readyIssue(DAY, { zh: false }); w.resend.rejectAddresses.add('r2@example.com') }
  it('the reason can’t be read: the mail goes out with what the run saw', async () => {
    await one(); expect((await broken('selectDistinct', chain, () => run('13:05'))).status).toBe(200)
    expect(owner()).toHaveLength(1); expect(owner()[0].text).toMatch(/refused 1 address: r2@example\.com[^]*Invalid `to` field/); expect(owner()[0].text).not.toContain('ran out of time'); expect(mails()).toHaveLength(2)
  })
  it('the refused addresses can’t be read: the mail goes out without them', async () => {
    await one(); expect((await broken('select', (what: unknown) => what && Object.keys(what as object).join() === 'email' ? chain() : undefined, () => run('13:05'))).status).toBe(200)
    expect(owner()).toHaveLength(1); expect(owner()[0].text).toMatch(/refused 1 address\. /)
  })
  it.each([['the first run', false], ['a later one', true]])('anything else that breaks there still reaches the owner, in %s', async (_, later) => {
    await one(); if (later) { half(); await w.addReaders(150).catch(() => w.sql(`INSERT INTO subscribers (email, frequency) SELECT 'q' || g || '@example.com', 'daily' FROM generate_series(1, 150) g`)); await run('11:05'); w.resend.plan = null }
    const before = owner().length, r = await broken('selectDistinct', () => { throw new Error('Connection terminated') }, () => run('13:05'))
    expect(r.status).toBe(500); expect(owner()).toHaveLength(before + 1); expect(owner()[before].subject).toBe(`[Daily Brief] Send failed for ${DAY}`)
  })
})

it('the “on hold” mail comes once a day, also when the note that it went was lost', async () => {
  await w.addReaders(2); await w.readyIssue(DAY, { zh: false }); await w.sql(`UPDATE drafts SET preview_sent_at = NULL`); w.resend.plan = ({ mails: [m] }) => m.subject.startsWith('[Preview') ? { status: 422, body: { statusCode: 422, name: 'validation_error', message: 'x' } } : null
  const held = () => owner().filter(m => m.subject.includes('on hold'))
  await run('11:05'); expect(held()).toHaveLength(1); await w.sql(`DELETE FROM send_log WHERE message LIKE '%you were told%'`); w.resend.plan = null; await run('12:05'); expect(held()).toHaveLength(1); expect(mails()).toEqual([])
})

it('10. a space at the end is not another text', async () => {
  const { sameWords } = await import('@/lib/copies'), t = { subject: 'A', previewText: '', body: 'B', writtenBy: 'owner' as const }
  expect(sameWords(t, { ...t, subject: 'A ', previewText: ' ', body: 'B \n' })).toBe(true); expect(sameWords(t, { ...t, body: 'B b' })).toBe(false)
})

describe('11. a day or a number that can’t be', () => {
  const at = (id: string) => ({ params: Promise.resolve({ id }) }), auth = { authorization: `Bearer ${w.CRON}` }
  it.each(['2026-13-45', '2026-02-30', '2026-00-10'])('%s is refused everywhere', async bad => {
    const days = await import('@/app/api/drafts/day/route'), who = await import('@/app/api/deliveries/route'), send = await import('@/app/api/send/route'), queue = await import('@/app/api/drafts/queue/route'), hook = await import('@/app/api/cron/preview/route')
    const all = [days.GET(w.get(`/x?date=${bad}`)), who.GET(w.get(`/x?issueDate=${bad}`)), send.GET(w.get(`/x?date=${bad}`)), hook.POST(w.post(`/x?date=${bad}`, {}, auth)), queue.POST(w.post('/x', { issueDate: bad, subject: 's', bodyMarkdown: w.BODY }, auth))]
    for (const r of await Promise.all(all)) expect(r.status).toBe(400)
    for (const r of [await save({ issueDate: bad, subject: 's', bodyMarkdown: 'x' }), await retry({ issueDate: bad }), await fix({ issueDate: bad, subject: 's', bodyMarkdown: 'x' }), await post(() => import('@/app/api/preview/route'), { date: bad, action: 'skip' })]) expect(r.status).toBe(400)
    expect(await w.sql(`SELECT 1 FROM drafts`)).toEqual([])
  })
  it.each(['99999999999', '2147483648', '-1', '1.5', 'x', '0'])('a row %s too', async bad => {
    const days = await import('@/app/api/drafts/day/route'), who = await import('@/app/api/deliveries/route'), d = await import('@/app/api/drafts/[id]/route'), s = await import('@/app/api/subscribers/[id]/route')
    for (const r of await Promise.all([days.GET(w.get(`/x?draft=${bad}`)), who.GET(w.get(`/x?id=${bad}`)), d.GET(w.get('/x'), at(bad)), d.DELETE(w.get('/x'), at(bad)), s.DELETE(w.get('/x'), at(bad)), s.PATCH(w.post('/x', { status: 'unsubscribed' }), at(bad))])) expect(r.status).toBe(400)
    const n = Number(bad); if (n > 9) for (const r of [await save({ id: n, subject: 's', bodyMarkdown: 'x' }), await send({ draftId: n }), await retry({ id: n })]) expect(r.status).toBe(400)
  })
  it('a page that makes no sense is the first one', async () => { const { GET } = await import('@/app/api/history/route'); for (const q of ['limit=x', 'offset=-5', 'limit=-1&offset=99999999999']) expect((await GET(w.get(`/x?${q}`))).status).toBe(200) })
})
