// Things that went wrong without anybody hearing of it: a second copy after a
// lost answer, an alert nobody got, a job that never ran, an old list.
import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', NEXT = '2026-07-16', OWNER = 'owner@example.com'
const TEXT = 'An extrra note about rents in Toronto. '.repeat(12), FIXED = TEXT.replaceAll('extrra', 'extra')
const read = async (r: Response) => ({ status: r.status, body: await r.json() })
const save = async (b: object) => { const { POST } = await import('@/app/api/drafts/route'); return read(await POST(w.post('/x', { language: 'en', writtenBy: 'owner', subject: 'A note', bodyMarkdown: TEXT, ...b }))) }
const send = async (b: object) => { const { POST } = await import('@/app/api/send/route'); return read(await POST(w.post('/x', { frequencies: ['daily'], languages: ['en'], ...b }))) }
const open = async (q: string) => { const { GET } = await import('@/app/api/drafts/day/route'); return (await read(await GET(w.get(`/x?${q}`)))).body }
const generate = async () => { const { GET } = await import('@/app/api/cron/generate/route'); return read(await GET(w.cronGet('/api/cron/generate'))) }
const today = async () => { const { GET } = await import('@/app/api/preview/route'); return (await read(await GET())).body as { items: { previewSentAt: string | null }[]; warnings: { key: string; message: string }[] } }
const warned = async () => (await today()).warnings.map(x => x.key)
const mails = () => w.resend.mails.filter(m => !m.to.includes(OWNER))
const on = async () => { await w.setting('autosend_enabled', 'true'); await w.setting('schedule_frequency', 'daily') }

describe('1. an extra issue sent by hand', () => {
  it('fixed and sent again after a lost answer: refused until the owner says yes to that send, by when it was', async () => {
    await w.addReaders(3); w.at(`${DAY}T15:00:00Z`)
    const first = (await save({})).body
    expect((await send({ draftId: first.id, base: first.updatedAt })).body).toMatchObject({ sent: 3 }) // and nobody hears the answer
    w.at(`${DAY}T15:05:00Z`)
    const { before } = await open(`draft=${first.id}`); expect(before).toEqual({ at: `${DAY}T15:00:00.000Z`, readers: 3, running: false })
    const fixed = (await save({ id: first.id, base: first.updatedAt, bodyMarkdown: FIXED })).body; expect(fixed.usedAt).toBeTruthy()
    const again = { draftId: fixed.id, base: fixed.updatedAt }
    expect(await send(again)).toMatchObject({ status: 409, body: { code: 'went_out', error: expect.stringContaining('went out to 3 readers on July 15'), before } })
    expect(await send({ ...again, again: true })).toMatchObject({ status: 409 }); expect(mails()).toHaveLength(3)
    expect((await send({ ...again, again: before.at })).body).toMatchObject({ sent: 3 }); expect(mails()).toHaveLength(6)
    // The yes was for the first one. A third needs its own.
    w.at(`${DAY}T15:09:00Z`); const third = (await save({ id: fixed.id, base: fixed.updatedAt, bodyMarkdown: `${FIXED} More.` })).body
    expect((await send({ draftId: third.id, base: third.updatedAt, again: before.at })).status).toBe(409); expect(mails()).toHaveLength(6)
  })
  it('the server died before it could mark the draft: it is known all the same', async () => {
    await w.addReaders(3); w.at(`${DAY}T15:00:00Z`); const d = (await save({})).body
    await send({ draftId: d.id }); await w.sql(`UPDATE drafts SET used_at = NULL`)
    const fixed = (await save({ id: d.id, base: d.updatedAt, bodyMarkdown: FIXED })).body
    expect((await send({ draftId: fixed.id })).body.code).toBe('went_out'); expect(mails()).toHaveLength(3)
  })
  it('given a day, it asks too, and the morning job sends it once the owner said yes', async () => {
    await w.addReaders(3); await on(); w.at(`${DAY}T15:00:00Z`); const d = (await save({})).body; await send({ draftId: d.id })
    const move = { id: d.id, base: d.updatedAt, bodyMarkdown: FIXED, issueDate: NEXT }, no = await save(move)
    expect(no).toMatchObject({ status: 409, body: { code: 'went_out', before: { readers: 3 } } }); expect(await w.sql(`SELECT 1 FROM drafts WHERE issue_date IS NOT NULL`)).toHaveLength(0)
    expect((await save({ ...move, again: no.body.before.at })).body).toMatchObject({ issueDate: NEXT, usedAt: null })
    w.at(`${NEXT}T09:05:00Z`); await generate(); w.at(`${NEXT}T11:05:00Z`); await w.runSend(); expect(mails()).toHaveLength(6)
  })
  it('one that reached nobody is not a send, and the same press twice is still one', async () => {
    await w.addReaders(2); w.at(`${DAY}T15:00:00Z`); const d = (await save({})).body
    w.resend.plan = () => ({ status: 403, body: { statusCode: 403, name: 'validation_error', message: 'The domain is not verified' } }); expect((await send({ draftId: d.id })).status).toBe(502)
    w.resend.plan = null; const fixed = (await save({ id: d.id, base: d.updatedAt, bodyMarkdown: FIXED })).body
    expect((await send({ draftId: d.id, base: fixed.updatedAt })).body).toMatchObject({ sent: 2 }); expect((await send({ draftId: d.id })).body).toMatchObject({ alreadySent: true }); expect(mails()).toHaveLength(2)
  })
})

describe('2. a list with a status column nobody named', () => {
  const sheet = async (text: string) => (await import('@/lib/import-rows')).openSheet(new TextEncoder().encode(text))
  it('one word it knows makes the whole column count, and the others are named', async () => {
    const kit = await sheet('email,state\na@example.com,active\nb@example.com,cancelled\nc@example.com,bounced\n')
    expect(kit.rows.map(r => r.status)).toEqual(['active', 'archived', 'bounced']); expect(kit.problems).toEqual([expect.stringMatching(/“cancelled” under “state”.*no mail/)])
    const type = await sheet('email,subscriber_type\na@example.com,active\nb@example.com,unsubscribed\nc@example.com,removed\nd@example.com,undeliverable\n')
    expect(type.rows.map(r => r.status)).toEqual(['active', 'unsubscribed', 'archived', 'archived']); expect(type.problems).toEqual([expect.stringMatching(/“removed”, “undeliverable” under “subscriber_type”/)])
  })
  it('a province is not a status, and a note is about one person', async () => {
    const s = await sheet('email,state,notes,tags\na@example.com,ON,unsubscribed in March,vip\nb@example.com,BC,met at the fair,"vip, opted out"\nc@example.com,QC,likes chess,vip\n')
    expect(s.rows.map(r => r.status)).toEqual(['unsubscribed', 'unsubscribed', 'active']); expect(s.problems).toEqual([]); expect(s.unused).toEqual(['state'])
  })
})

describe('3. a From address the mail service refuses', () => {
  const refuse = (from: string) => { w.resend.plan = ({ mails }) => mails[0].from.includes(from) ? { status: 403, body: { statusCode: 403, name: 'validation_error', message: `The ${from} domain is not verified` } } : null }
  it('the alert comes from FROM_EMAIL instead, and Today says what was refused until a mail goes through', async () => {
    await w.addReaders(2); await w.readyIssue(DAY, { zh: false }); await w.setting('from_email', 'news@typo.example'); refuse('typo.example'); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    const got = w.resend.to(OWNER); expect(got).toHaveLength(1); expect(got[0]).toMatchObject({ from: expect.stringContaining('brief@example.com'), subject: expect.stringContaining('failed') }); expect(got[0].text).toContain('typo.example domain is not verified')
    expect((await today()).warnings).toContainEqual({ key: 'from_email', message: expect.stringMatching(/last mail to you was refused, on July 15.*domain is not verified/) })
    w.resend.plan = null; const { POST } = await import('@/app/api/send-test/route'); await POST(w.post('/x', { subject: 'x', bodyMarkdown: 'y' })); expect(await warned()).not.toContain('from_email')
  })
  it('the variable is refused too, or is the same address: no third try, and Today says so', async () => {
    const { loadSettings, notifyOwner } = await import('@/lib/cron')
    refuse('example.com'); expect(await notifyOwner(await loadSettings(), 'x', 'y')).toBe(false); expect(w.resend.calls).toHaveLength(1); expect(await warned()).toContain('from_email')
  })
  it('an answer that never came is not tried from another address, because it may have arrived', async () => {
    await w.setting('from_email', 'news@other.example'); w.resend.plan = () => 'lost-reply'
    const { loadSettings, notifyOwner } = await import('@/lib/cron'); await notifyOwner(await loadSettings(), 'x', 'y'); expect(w.resend.to(OWNER)).toHaveLength(1)
    expect((await today()).warnings).toContainEqual({ key: 'OWNER_MAIL', message: expect.stringContaining('may not have arrived') })
  })
})

describe('4. the morning jobs don’t run', () => {
  it('CRON_SECRET is missing: on the list of things to fix', async () => { await on(); delete process.env.CRON_SECRET; expect(await warned()).toContain('CRON_SECRET') })
  it('nothing for 26 hours is said, and not on the first day, nor with sending off', async () => {
    await on(); w.at(`${DAY}T15:00:00Z`); await w.sql(`UPDATE settings SET value = '${DAY}T15:00:00.000Z' WHERE key LIKE 'migration:%'`) // when the tables were made
    expect(await warned()).not.toContain('JOBS')
    w.at(`${NEXT}T14:00:00Z`); expect(await warned()).not.toContain('JOBS'); w.at(`${NEXT}T18:00:00Z`); expect((await today()).warnings[0]).toMatchObject({ key: 'JOBS', message: expect.stringContaining('ever run') })
    w.at('2026-07-17T09:05:00Z'); await generate(); expect(await warned()).not.toContain('JOBS')
    w.at('2026-07-18T12:00:00Z'); expect((await today()).warnings[0]).toMatchObject({ key: 'JOBS', message: expect.stringContaining('since July 17') })
    await w.setting('autosend_enabled', 'false'); expect(await warned()).not.toContain('JOBS')
  })
  it('a day sent by hand logs nothing, and that is no silence; a site that just got this version goes by its log', async () => {
    await on(); await w.sql(`UPDATE settings SET value = '2026-07-01T09:00:00.000Z' WHERE key LIKE 'migration:%'`); w.at(`${DAY}T09:00:00Z`)
    await w.sql(`INSERT INTO send_log (job, status, created_at) VALUES ('generate', 'ok', '2026-07-14 09:05')`); expect(await warned()).not.toContain('JOBS')
    await w.sql(`INSERT INTO sent_emails (subject, body_markdown, issue_date) VALUES ('x', 'y', '${DAY}')`); await generate(); w.at(`${NEXT}T08:00:00Z`); expect(await warned()).not.toContain('JOBS')
  })
})

describe('5. the database is down for the whole morning', () => {
  it('the owner hears it from the address in the variables, once', async () => {
    w.at(`${DAY}T11:05:00Z`); w.breakDatabase(); expect((await w.runSend()).status).toBe(500)
    expect(w.resend.to(OWNER)).toMatchObject([{ subject: expect.stringContaining('database can\'t be reached'), from: expect.stringContaining('brief@example.com') }])
    for (const t of ['12', '13']) { w.at(`${DAY}T${t}:05:00Z`); await w.runSend() }
    expect(w.resend.to(OWNER)).toHaveLength(1)
  })
  it('not from the winter run that is too early to send anything', async () => { w.at('2026-12-28T11:05:00Z'); w.breakDatabase(); await w.runSend(); expect(w.resend.mails).toEqual([]) })
})

describe('7. the owner’s own inbox bounces', () => {
  let n = 0
  const hook = async (type: string, data: object, at = new Date()) => {
    const raw = JSON.stringify({ type, created_at: at.toISOString(), data: { email_id: 're_x', to: ['Owner@example.com'], ...data } }), id = `msg_${++n}`, time = String(Math.floor(Date.now() / 1000))
    const sig = createHmac('sha256', Buffer.from(process.env.RESEND_WEBHOOK_SECRET!.replace('whsec_', ''), 'base64')).update(`${id}.${time}.${raw}`).digest('base64')
    const { POST } = await import('@/app/api/webhooks/resend/route')
    const r = await POST(new Request(`${w.BASE}/x`, { method: 'POST', body: raw, headers: { 'svix-id': id, 'svix-timestamp': time, 'svix-signature': `v1,${sig}` } })); await w.settle(); expect(r.status).toBe(200)
  }
  const gone = { subject: `[Preview ${DAY}] Rates went up`, bounce: { type: 'Permanent', message: 'No mailbox owner@example.com here' } }
  it('is logged and on Today, and the issue is held for a preview that arrives', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T07:00:00Z`); await hook('email.bounced', gone)
    expect(await w.sql(`SELECT status, message FROM send_log WHERE job = 'webhook'`)).toEqual([{ status: 'error', message: expect.stringMatching(/preview for .*No mailbox \[address\] here\. The issue is held/) }])
    const t = await today(); expect(t.items[0].previewSentAt).toBeNull(); expect(t.warnings).toContainEqual({ key: 'owner_email', message: expect.stringContaining('sent back the last mail') })
    // The job mails it again, that one bounces too, and so does the one the first run sends.
    w.at(`${DAY}T09:05:00Z`); await generate(); await hook('email.bounced', gone)
    for (const h of ['11', '12', '13']) { w.at(`${DAY}T${h}:05:00Z`); expect((await w.runSend()).body.reason).toBe('no_preview'); await hook('email.suppressed', { subject: gone.subject }) }
    expect(mails()).toEqual([])
  })
  it('one that comes back before the preview was even marked as sent counts too', async () => {
    await on(); w.at(`${DAY}T09:05:00Z`); await w.sql(`INSERT INTO drafts (subject, body_markdown, language, issue_date, written_by) VALUES ('Mine', $1, 'en', '${DAY}', 'owner')`, [TEXT])
    const real = globalThis.fetch; vi.stubGlobal('fetch', async (u: string, o: RequestInit) => { const r = await real(u, o); await hook('email.suppressed', {}); return r })
    await generate(); expect(await w.sql(`SELECT preview_sent_at FROM drafts`)).toEqual([{ preview_sent_at: null }])
  })
  it('a mail that arrives ends the warning', async () => {
    await w.readyIssue(DAY); w.at(`${DAY}T07:00:00Z`); await hook('email.bounced', gone); w.at(`${DAY}T07:10:00Z`); await hook('email.delivered', {}); expect(await warned()).not.toContain('owner_email')
  })
  it('a full mailbox takes back only the mail that bounced', async () => {
    await w.readyIssue(DAY); w.at(`${DAY}T07:00:00Z`); const full = { type: 'Transient', message: 'Mailbox full' }
    await hook('email.bounced', { subject: '[TEST] x', bounce: full }); expect((await today()).items[0].previewSentAt).toBeTruthy()
    await hook('email.bounced', { subject: gone.subject, bounce: full }); expect((await today()).items[0].previewSentAt).toBeNull()
  })
  it('a reader’s bounce changes nothing for the owner', async () => { await w.readyIssue(DAY); await hook('email.bounced', { ...gone, to: ['a@example.com'] }); expect(await warned()).not.toContain('owner_email'); expect(await w.sql(`SELECT 1 FROM send_log`)).toHaveLength(0) })
})

describe('8. an old export with someone who was erased in it', () => {
  const imp = async (b: object) => { const { POST } = await import('@/app/api/subscribers/import/route'); return (await read(await POST(w.post('/x', b)))).body }
  const erase = async (email: string) => { const { DELETE } = await import('@/app/api/subscribers/[id]/route'), [{ id }] = await w.sql<{ id: number }>(`SELECT id FROM subscribers WHERE email = $1`, [email]); await DELETE(w.get('/x'), { params: Promise.resolve({ id: String(id) }) }) }
  const rows = [{ email: 'Left@example.com' }, { email: 'new@example.com' }]
  it('they stay out, the check says so, and no address is kept', async () => {
    await w.addReader('Left@example.com', { status: 'unsubscribed' }); await erase('Left@example.com')
    expect(await imp({ rows, check: true })).toEqual({ mail: 1, off: 0, here: 0, erased: 1, invalid: 0 }); expect(await imp({ rows })).toMatchObject({ inserted: 1 })
    expect((await w.sql<{ email: string }>(`SELECT email FROM subscribers`)).map(r => r.email)).toEqual(['new@example.com']); expect(JSON.stringify(await w.sql(`SELECT * FROM erased`))).not.toMatch(/left/i)
  })
  it('also someone erased by an earlier version, known by the issue they got', async () => {
    await w.addReader('left@example.com'); await w.readyIssue(DAY); w.at(`${DAY}T11:05:00Z`); await w.runSend(); await erase('left@example.com'); await w.sql(`DELETE FROM erased`)
    expect(await imp({ rows, check: true })).toMatchObject({ mail: 1, erased: 1 })
  })
  it('they can still sign up themselves', async () => { await w.addReader('left@example.com'); await erase('left@example.com'); await w.subscribe({ email: 'left@example.com' }); expect((await w.reader('left@example.com')).status).toBe('active') })
})

describe('9. sending is switched off while an issue is going out', () => {
  it('the batch that left arrives, the next one doesn’t, and the log says why', async () => {
    await w.addReaders(150); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`)
    w.resend.plan = ({ path }) => { if (path.endsWith('/batch')) void w.setting('autosend_enabled', 'false') }
    expect((await w.runSend()).body).toMatchObject({ reason: 'autosend_off', sent: 100, missed: 50 }); expect(mails()).toHaveLength(100)
    expect((await w.sql<{ message: string }>(`SELECT message FROM send_log WHERE job = 'send'`))[0].message).toMatch(/turned automatic sending off.*100 readers have it, 50 were not mailed/)
  })
  it('sent by hand, the switch has no say', async () => {
    await w.addReaders(150); await w.readyIssue(DAY, { zh: false }); await w.setting('autosend_enabled', 'false'); w.at(`${DAY}T14:05:00Z`)
    const [{ id }] = await w.sql<{ id: number }>(`SELECT id FROM drafts`); expect((await send({ draftId: id })).body).toMatchObject({ sent: 150 })
  })
})

it('11. npm run local asks nobody', async () => {
  process.env.DATABASE_LOCAL_ENDPOINT = 'http://127.0.0.1:1/sql'
  const asked = vi.fn(async () => Response.json([])); vi.stubGlobal('fetch', asked)
  try { const q = await import('@/lib/queue'); expect(await q.listQueuedDates()).toEqual([]); expect(await q.queuedFromGitHub(DAY, 'en')).toBeNull(); expect(asked).not.toHaveBeenCalled() } finally { delete process.env.DATABASE_LOCAL_ENDPOINT }
})
