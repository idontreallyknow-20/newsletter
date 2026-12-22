// The morning a new version replaces the old one: old rows, old tables, half-finished sends.
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', NEXT = '2026-07-16', OWN = 'My own piece about rents in Toronto. '.repeat(12)
const mails = () => w.resend.mails.filter(m => !m.to.includes('owner@example.com'))
const generate = async () => { const { GET } = await import('@/app/api/cron/generate/route'); await GET(w.cronGet('/api/cron/generate')) }

describe('a send the old version left unfinished', () => {
  it.each(['sending', 'failed'])('%s: nobody is mailed again, it is an error and not "done", and the owner hears once', async status => {
    await w.addReaders(5); await w.readyIssue(DAY, { zh: false })
    await w.sql(`INSERT INTO sent_emails (subject, body_markdown, slug, issue_date, status, recipient_count) VALUES ('Rates went up',$1,'rates-went-up',$2,$3,0)`, [w.BODY, DAY, status])
    for (const t of ['11:05', '12:05', '13:05']) { w.at(`${DAY}T${t}:00Z`); await w.runSend() }
    w.at(`${NEXT}T09:05:00Z`); await generate()
    expect(mails()).toEqual([])
    const log = await w.sql<{ status: string }>(`SELECT status FROM send_log WHERE job='send'`)
    expect(log.length).toBeGreaterThan(0); expect(log.every(l => l.status === 'error')).toBe(true)
    expect(w.resend.to('owner@example.com').filter(m => /stopped partway|missed/.test(m.subject))).toHaveLength(1)
  })
  it('an archived issue is not reported as missed', async () => {
    await w.addReaders(2); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    const { POST } = await import('@/app/api/history/archive-all/route'); await POST()
    w.at(`${NEXT}T09:05:00Z`); await generate()
    expect(w.resend.to('owner@example.com').filter(m => /missed/.test(m.subject))).toEqual([])
  })
})

describe('a draft from before anyone kept track of who wrote it', () => {
  it('is never written over, asks who wrote it, and says AI to readers until the owner answers', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY, { zh: false, body: OWN }); await w.sql(`UPDATE drafts SET written_by = NULL`); w.at(`${DAY}T08:00:00Z`)
    vi.stubGlobal('fetch', async () => Response.json({ subject: 'AI', bodyMarkdown: 'Machine text. '.repeat(30) }))
    const push = await import('@/app/api/cron/preview/route'); await push.POST(w.cronGet(`/api/cron/preview?date=${DAY}`)); vi.unstubAllGlobals()
    const items = async () => { const { GET } = await import('@/app/api/preview/route'); return (await (await GET()).json()).items }
    vi.stubGlobal('fetch', async () => Response.json([])); expect(await items()).toMatchObject([{ subject: 'Rates went up', authorKnown: false, writtenBy: 'ai' }])
    const { POST } = await import('@/app/api/drafts/route'), [d] = await w.sql<{ id: number }>(`SELECT id FROM drafts`)
    const saved = async (o: object) => (await (await POST(w.post('/x', { id: d.id, subject: 'Rates went up', bodyMarkdown: OWN, ...o }))).json()).writtenBy
    expect(await saved({})).toBeNull(); expect(await saved({ writtenBy: 'owner' })).toBe('owner')
  })
})

describe('two old drafts for one day', () => {
  const two = async () => {
    await w.addReader('en@example.com'); await w.setting('autosend_enabled', 'true'); await w.setting('schedule_frequency', 'daily')
    await w.sql(`INSERT INTO drafts (subject, body_markdown, language, issue_date, updated_at, preview_sent_at) VALUES ('First',$1,'en',$2,'2026-07-15 08:00',now()),('Second',$1,'en',$2,'2026-07-15 08:01',now())`, [OWN, DAY])
  }
  it.each(['First', 'Second'])('the old version put the stop on "%s": the day is stopped, says so, and can be put back on', async which => {
    await two(); await w.sql(`UPDATE drafts SET skipped_at = now() WHERE subject = $1`, [which]); w.at(`${DAY}T11:05:00Z`)
    expect((await w.runSend()).body.reason).toBe('skipped'); expect(mails()).toEqual([])
    const { GET, POST } = await import('@/app/api/preview/route'); expect((await (await GET()).json()).items).toMatchObject([{ subject: 'Second', skipped: true }])
    await POST(w.post('/x', { date: DAY, action: 'unskip' })); await w.runSend(); expect(mails()).toHaveLength(1)
  })
})

describe('the tables', () => {
  it('the first build reads the live database before its new columns exist: the archive is there, Chinese and all', async () => {
    await w.sql(`INSERT INTO sent_emails (subject, body_markdown, slug, issue_date) VALUES ('Old',$1,'old','2026-07-01')`, ['a \u0008 b'])
    await w.sql(`INSERT INTO drafts (subject, body_markdown, language, issue_date) VALUES ('旧','正文','zh','2026-07-01')`)
    for (const c of ['written_by', 'written_by_zh', 'subject_zh', 'preview_text_zh', 'body_markdown_zh']) await w.sql(`ALTER TABLE sent_emails DROP COLUMN ${c}`)
    vi.stubEnv('NEXT_PHASE', 'phase-production-build')
    try {
      const { dailyIssues, dailyIssue } = await import('@/lib/archive')
      expect(await dailyIssues()).toMatchObject([{ slug: 'old', date: '2026-07-01', subjectZh: '旧', hasZh: true, writtenBy: 'ai' }])
      expect((await dailyIssue('old'))?.sentAt).toBeInstanceOf(Date)
      const { GET } = await import('@/app/feed.xml/route'); expect(await (await GET()).text()).not.toMatch(/[\u0000-\u0008\u000b\u000c]/)
    } finally { vi.unstubAllEnvs() }
  })
  it('two servers starting at once: the one that loses the race tries again', async () => {
    await w.sql(`DELETE FROM settings WHERE key LIKE '%schema%'`); vi.resetModules()
    const { db } = await import('./harness'), real = (db as unknown as { execute: (q: unknown) => Promise<unknown> }).execute
    const target = (globalThis as unknown as { __emailDb: { execute: unknown } }).__emailDb
    let failed = false, n = 0 // the first call only reads the version, and a miss there is normal
    target.execute = (q: unknown) => { if (++n === 2) { failed = true; return Promise.reject(Object.assign(new Error('duplicate key value violates unique constraint "pg_type_typname_nsp_index"'), { code: '23505' })) } return real(q) }
    try { const { ensureSchema } = await import('@/lib/ensure-schema'); await ensureSchema(); expect(failed).toBe(true) } finally { target.execute = real }
  })
  it('two old drafts for one day do not stop the upgrade, and the owner’s own is the one that counts', async () => {
    await w.sql(`DROP INDEX IF EXISTS drafts_day_uq`); await w.sql(`DELETE FROM settings WHERE key LIKE '%schema%'`)
    for (const [s, by] of [['Mine', 'owner'], ['AI', 'ai']]) await w.sql(`INSERT INTO drafts (subject, body_markdown, language, issue_date, written_by) VALUES ($1,'x','en','2027-01-05',$2)`, [s, by])
    vi.resetModules()
    const { ensureSchema } = await import('@/lib/ensure-schema'), { draftFor } = await import('@/lib/drafts')
    await ensureSchema()
    expect((await draftFor('2027-01-05', 'en'))?.subject).toBe('Mine')
  })
})
