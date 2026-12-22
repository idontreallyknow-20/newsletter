// The right story, in the right language, with the right label.
import { describe, expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))
w.useEmailWorld()

const DAY = '2026-07-15', OWN = 'My own piece about rents in Toronto. '.repeat(12)
const to = (a: string) => w.resend.to(a)
const zhReader = () => w.addReader('zh@example.com', { language: 'zh' })
const send = async (b: object) => { const { POST } = await import('@/app/api/send/route'); const r = await POST(w.post('/x', b)); return { status: r.status, body: await r.json() } }

describe('Chinese readers', () => {
  it('Send now over an AI draft: they do not get the AI’s old story', async () => {
    await w.addReader('en@example.com'); await zhReader(); await w.readyIssue(DAY); w.at(`${DAY}T10:00:00Z`)
    expect((await send({ subject: 'Rents', bodyMarkdown: OWN, issueDate: DAY, writtenBy: 'owner' })).status).toBe(200)
    expect(to('zh@example.com')[0].html).not.toContain('央行今天加息'); expect(to('zh@example.com')[0].html).toContain('rents in Toronto')
    expect((await w.sql(`SELECT subject, written_by FROM drafts WHERE language='en'`))[0]).toEqual({ subject: 'Rents', written_by: 'owner' })
  })
  it('the queue file is pushed again with a new story and no Chinese: the old one stays home', async () => {
    await zhReader(); await w.readyIssue(DAY); w.at(`${DAY}T08:00:00Z`)
    const real = globalThis.fetch
    vi.stubGlobal('fetch', async (u: RequestInfo | URL, i?: RequestInit) => String(u).includes(`${DAY}.en.json`) ? Response.json({ subject: 'Chips', bodyMarkdown: 'Chips are scarce again. '.repeat(20) }) : real(u, i))
    const { POST } = await import('@/app/api/cron/preview/route'); expect((await POST(w.cronGet(`/api/cron/preview?date=${DAY}`))).status).toBe(200)
    w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(to('zh@example.com')[0].html).not.toContain('央行今天加息')
  })
  it.each([['after', true], ['before', false]])('AI Chinese queued %s the owner wrote another story stays home', async (_n, first) => {
    await zhReader(); await w.setting('autosend_enabled', 'true'); await w.setting('schedule_frequency', 'daily'); w.at(`${DAY}T03:00:00Z`)
    const drafts = await import('@/app/api/drafts/route'), queued = await import('@/app/api/drafts/queue/route')
    const own = () => drafts.POST(w.post('/x', { language: 'en', writtenBy: 'owner', subject: 'Rents', bodyMarkdown: OWN, issueDate: DAY }))
    const chinese = async () => { const r = await queued.POST(w.post('/x', { subject: '加息了', bodyMarkdown: w.BODY_ZH, language: 'zh', issueDate: DAY }, { authorization: `Bearer ${w.CRON}` })); return [r.status, (await r.json()).error] }
    if (first) { await own(); expect(await chinese()).toEqual([409, 'owner_wrote_it']) } else { expect(await chinese()).toEqual([409, 'english_first']); await own() }
    const { GET } = await import('@/app/api/cron/generate/route'); w.at(`${DAY}T09:05:00Z`); await GET(w.cronGet('/x')); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(to('zh@example.com')[0].subject).toBe('Rents')
  })
  it.each([['owner', 'ai', '这一期由Joseph Leung撰写。中文版由AI翻译。'], ['ai', 'owner', '英文稿由AI连夜起草，中文版由Joseph Leung撰写。'], ['ai', 'ai', '稿子由AI连夜起草。'], ['owner', 'owner', '这一期由Joseph Leung撰写。</p>']])('English by %s, Chinese by %s: the label names both', async (en, zh, says) => {
    await zhReader(); await w.readyIssue(DAY); await w.sql(`UPDATE drafts SET written_by = CASE language WHEN 'en' THEN $1 ELSE $2 END`, [en, zh]); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(to('zh@example.com')[0].html).toContain(says)
  })
  it('get an AI draft in English with no word about a Chinese author', async () => {
    await zhReader(); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    expect(to('zh@example.com')[0].html).toContain('稿子由AI连夜起草'); expect(to('zh@example.com')[0].html).not.toContain('中文版由')
  })
  it('get the English with a note, and no claim that AI translated it', async () => {
    await zhReader(); await w.readyIssue(DAY, { zh: false }); await w.sql(`UPDATE drafts SET written_by='owner'`); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    const { html } = to('zh@example.com')[0]
    expect(html).toContain('没有中文版'); expect(html).not.toContain('中文版由 AI 翻译')
  })
  it('never get a translation that was cut off halfway', async () => {
    await zhReader(); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`); vi.stubEnv('ANTHROPIC_API_KEY', 'x')
    const real = globalThis.fetch
    vi.stubGlobal('fetch', async (u: RequestInfo | URL, i?: RequestInit) => String(u).includes('anthropic') ? Response.json({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'max_tokens', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 3000 }, content: [{ type: 'text', text: 'SUBJECT: 加息\n\n央行今天加息，这意味着你的房贷' }] }) : real(u, i))
    try { await w.runSend() } finally { vi.unstubAllEnvs() }
    expect(to('zh@example.com')[0].html).not.toContain('这意味着你的房贷')
  })
  it('a translator that hangs is asked once, not three times', async () => {
    let n = 0
    vi.stubGlobal('fetch', (_u: unknown, i: RequestInit) => new Promise((_r, no) => { n++; i.signal!.addEventListener('abort', () => no(new DOMException('x', 'AbortError'))) }))
    const { default: Anthropic } = await import('@anthropic-ai/sdk'), { translateIssue } = await import('@/lib/translate')
    await expect(translateIssue(new Anthropic({ apiKey: 'x' }), 's', 'b', 200)).rejects.toThrow(); expect(n).toBe(1)
  }, 20_000)
})

describe('Send now after the morning issue is out', () => {
  it('another text is refused, never reported as sent', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    const r = await send({ subject: 'Mine', bodyMarkdown: OWN, issueDate: DAY, writtenBy: 'owner' })
    expect(r).toMatchObject({ status: 409, body: { code: 'day_sent' } }); expect(r.body.success).toBeUndefined()
    expect(to('en@example.com')).toHaveLength(1)
  })
  it('a first try that reached nobody sends the text as it is now', async () => {
    await w.addReader('en@example.com'); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`)
    w.resend.plan = ({ path }) => path.endsWith('/batch') ? { status: 403, body: { statusCode: 403, name: 'validation_error', message: 'not verified' } } : null
    await w.runSend(); w.resend.plan = null
    await w.sql(`UPDATE drafts SET body_markdown = $1, subject = 'Fixed'`, [`${w.BODY} One more line.`])
    w.at(`${DAY}T12:05:00Z`); await w.runSend()
    expect(to('en@example.com').map(m => m.subject)).toEqual(['Fixed']); expect(to('en@example.com')[0].html).toContain('One more line.')
    expect((await w.sql(`SELECT subject, status FROM sent_emails`))[0]).toEqual({ subject: 'Fixed', status: 'sent' })
  })
  it.each(['the next run', 'Send now'])('and the Chinese edition, the preview line and the byline as they are now: %s', async how => {
    await w.addReader('en@example.com'); await zhReader(); await w.readyIssue(DAY); w.at(`${DAY}T11:05:00Z`)
    w.resend.plan = ({ path }) => path.endsWith('/batch') ? { status: 403, body: { statusCode: 403, name: 'validation_error', message: 'not verified' } } : null
    await w.runSend(); w.resend.plan = null; w.at(`${DAY}T12:05:00Z`)
    await w.sql(`UPDATE drafts SET body_markdown = $1, subject = '改好了' WHERE language = 'zh'`, [`${w.BODY_ZH}\n\n新的一句。`])
    await w.sql(`UPDATE drafts SET preview_text = 'A better line', written_by = 'owner' WHERE language = 'en'`)
    if (how === 'Send now') expect((await send({ draftId: (await w.sql<{ id: number }>(`SELECT id FROM drafts WHERE language = 'en'`))[0].id })).status).toBe(200); else await w.runSend()
    expect(to('zh@example.com').map(m => m.subject)).toEqual(['改好了']); expect(to('zh@example.com')[0].html).toContain('新的一句。')
    expect(to('en@example.com')[0].html).toContain('A better line'); expect(to('en@example.com')[0].html).toContain('Joseph Leung wrote this issue.')
  })
})

describe('who gets which issue', () => {
  it('a daily reader gets the weekly issue when the schedule is once a week', async () => {
    await w.addReader('d@example.com', { frequency: 'daily' }); await w.readyIssue('2026-07-13'); await w.setting('schedule_frequency', 'weekly')
    w.at('2026-07-13T11:05:00Z'); await w.runSend(); expect(to('d@example.com')).toHaveLength(1)
  })
  it('on a weekdays schedule with a Sunday weekly, a weekly reader gets Friday’s and only that', async () => {
    await w.addReader('k@example.com', { frequency: 'weekly' }); await w.setting('schedule_day', '0')
    for (let d = 13; d < 20; d++) { await w.readyIssue(`2026-07-${d}`, { zh: false, subject: `S${d}`, body: `${w.BODY} ${d}` }); await w.setting('schedule_frequency', 'weekdays'); w.at(`2026-07-${d}T11:05:00Z`); await w.runSend() }
    expect(to('k@example.com').map(m => m.subject)).toEqual(['S17'])
  })
})

it('the form, the welcome email and the send name the same weekly day', async () => {
  await w.setting('schedule_frequency', 'weekdays'); await w.setting('schedule_day', '0')
  const { sendingDay } = await import('@/lib/sending-day'); expect(await sendingDay()).toBe(5)
  await w.subscribe({ email: 'a@example.com', frequency: 'weekly' }); expect(to('a@example.com')[0].text).toContain('Friday')
  await w.readyIssue('2026-07-17', { zh: false }); await w.setting('schedule_frequency', 'weekdays'); w.at('2026-07-17T11:05:00Z'); await w.runSend(); expect(to('a@example.com')).toHaveLength(2)
})

describe('the page behind the email', () => {
  it('opens for the first readers while the rest are still being sent', async () => {
    await w.addReaders(150); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`)
    const { createIssue } = await import('@/lib/send-issue'), { dailyIssue } = await import('@/lib/archive')
    await createIssue({ issueDate: DAY, date: DAY, en: { subject: 'Rates went up', bodyMarkdown: w.BODY }, frequencies: ['daily'], languages: ['en'] })
    expect(await dailyIssue('rates-went-up')).not.toBeNull()
  })
  it('a hand-sent email with no day has no page, so it has no link to one', async () => {
    await w.addReader('en@example.com'); w.at(`${DAY}T15:00:00Z`)
    await send({ subject: 'By hand', bodyMarkdown: w.BODY, frequencies: ['daily'], languages: ['en'] })
    expect(to('en@example.com')[0].html).not.toMatch(/\/issues\/[a-z0-9-]+"/)
  })
  it('an issue taken off the site stays off when someone who missed it gets it', async () => {
    await w.addReaders(2); await w.readyIssue(DAY, { zh: false }); w.at(`${DAY}T11:05:00Z`); await w.runSend()
    const { POST } = await import('@/app/api/history/archive-all/route'), retry = await import('@/app/api/send/retry/route'); await POST()
    await retry.POST(w.post('/x', { issueDate: DAY }))
    expect((await w.sql(`SELECT status FROM sent_emails`))[0]).toEqual({ status: 'archived' })
  })
})
