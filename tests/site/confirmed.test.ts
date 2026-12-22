import { describe, expect, it, vi } from 'vitest'
import * as w from '../email/harness'
import { COPY } from '@/lib/copy'
import { nextFor, soon } from '@/lib/first-issue'

vi.mock('@/lib/db', async () => ({ db: (await import('../email/harness')).db }))
vi.mock('next/font/local', () => ({ default: () => ({ variable: '' }) }))
w.useEmailWorld()

const daily = { autosend_enabled: 'true', schedule_frequency: 'daily' }, at = (iso: string) => new Date(iso)

describe('the morning named after the confirm button', () => {
  it('is today until 7:00 in Toronto, and the next send day from then on', () => {
    expect(nextFor(daily, false, [], at('2026-12-22T11:59:00Z'))).toBe('2026-12-22')
    expect(nextFor(daily, false, [], at('2026-12-22T12:00:00Z'))).toBe('2026-12-23')
    expect(nextFor(daily, false, ['2026-12-22'], at('2026-12-22T11:00:00Z'))).toBe('2026-12-23')
    expect(nextFor({ ...daily, schedule_frequency: 'weekdays' }, false, [], at('2026-12-25T15:00:00Z'))).toBe('2026-12-28')
  })
  it('is the weekly day for a weekly reader, by the same rule as the send', () => {
    expect(nextFor(daily, true, [], at('2026-12-22T15:00:00Z'))).toBe('2026-12-28')
    expect(nextFor(daily, true, [], at('2026-12-28T15:00:00Z'))).toBe('2027-01-04')
    expect(nextFor({ ...daily, schedule_frequency: 'weekdays', schedule_day: '0' }, true, [], at('2026-12-22T15:00:00Z'))).toBe('2026-12-25')
    expect(nextFor({ ...daily, schedule_frequency: 'weekly', schedule_day: '3' }, false, [], at('2026-12-22T15:00:00Z'))).toBe('2026-12-23')
  })
  it('is left out when nothing goes out on its own', () => {
    for (const s of [{}, { ...daily, autosend_enabled: 'false' }, { ...daily, schedule_frequency: 'manual' }]) expect(nextFor(s, false, [], at('2026-12-22T15:00:00Z'))).toBeNull()
  })
  it('never holds the answer up', async () => {
    expect(await soon(() => new Promise<string>(() => {}), 'without', 5)).toBe('without')
    expect(await soon(async () => { throw new Error('down') }, 'without')).toBe('without')
    expect(await soon(async () => 'with', 'without')).toBe('with')
  })
})

describe('the page after the confirm button', () => {
  const show = (q: Record<string, string>) => w.page(() => import('@/app/(en)/confirm/page') as never, q)
  const link = async (o: { purpose?: 'confirm' | 'return'; language?: 'en' | 'zh'; frequency?: 'daily' | 'weekly'; ms?: number } = {}) => (await import('@/lib/secret')).signReaderGrant({ email: 'a@example.com', purpose: o.purpose ?? 'confirm', language: o.language ?? 'en', frequency: o.frequency ?? 'daily', exp: Date.now() + (o.ms ?? 1e6) })
  const sent = () => w.sql(`INSERT INTO sent_emails (subject, body_markdown, slug, issue_date, status, recipient_count, subject_zh, body_markdown_zh) VALUES ('Rates went up', $1, 'rates-went-up', '2026-12-21', 'sent', 1, '加息了', $2)`, [w.BODY, w.BODY_ZH])
  const on = async () => { w.at('2026-12-22T15:00:00Z'); await w.setting('autosend_enabled', 'true'); await w.setting('schedule_frequency', 'daily') }

  it('names the morning, offers the last issue and opens the reader’s own settings', async () => {
    await on(); await sent(); await w.addReader('a@example.com')
    const html = await show({ done: '1', t: await link() })
    expect(html).toContain('<h1>You’re on the list.</h1>'); expect(html).toContain('Your first issue is due Wednesday, December\u00a023, between 7:00 and 8:00 AM Toronto time.')
    expect(html).toContain('data-lands'); expect(html).toContain('We know the sun comes up at 7:48.'); expect(html).toContain('href="/issues/rates-went-up"')
    const pref = /href="(\/preferences\?[^"]*)"/.exec(html.slice(html.indexOf('<main')))![1].replace(/&amp;/g, '&')
    expect(await w.page(() => import('@/app/(en)/preferences/page') as never, new URL(pref, 'https://x.test').searchParams)).toContain('Settings for <strong>a@example.com</strong>')
  })
  it('says all of it in Chinese, with the Chinese issue', async () => {
    await on(); await sent(); await w.addReader('a@example.com', { language: 'zh', frequency: 'weekly' })
    const html = await show({ done: '1', t: await link({ language: 'zh', frequency: 'weekly' }) })
    for (const s of ['订阅成功。', '第一期预计12月28日星期一发出', COPY.zh.first.headline, '每周一期，中文版', 'href="/zh/issues/rates-went-up"', '加息了']) expect(html).toContain(s)
    expect(html).not.toContain('Headline to come')
  })
  it('opened again from the email, says it is done already and asks for nothing', async () => {
    await on(); await w.addReader('a@example.com')
    const html = await show({ t: await link() })
    expect(html).toContain('<h1>You’re already on the list.</h1>'); expect(html).not.toContain('action="/api/confirm"'); expect(html).not.toContain('data-lands'); expect(html).not.toContain('welcome email')
  })
  it('gives somebody coming back once a week their weekly morning, whatever they had before they left', async () => {
    await on(); await w.addReader('a@example.com', { status: 'unsubscribed', frequency: 'daily' })
    const html = await show({ t: await link({ purpose: 'return', frequency: 'weekly' }) })
    expect(html).toContain('one issue a week'); expect(html).toContain('December 28'); expect(html).not.toMatch(/December.23/)
  })
  it('does not tell somebody who has left since that an issue is coming', async () => {
    await on(); await w.addReader('a@example.com', { status: 'unsubscribed' })
    const html = await show({ done: '1', t: await link() })
    expect(html).toContain('<h1>You’re not on the list.</h1>'); expect(html).not.toContain('is due')
  })
  it('an expired link opens nobody’s settings and says nothing about the reader today', async () => {
    await on(); await w.addReader('a@example.com')
    const old = await show({ t: await link({ ms: -1 }) }), done = await show({ done: '1', t: await link({ ms: -1 }) })
    expect(old).toContain('That link has expired.'); expect(done).toContain('You’re on the list.')
    expect(old + done).not.toMatch(/token=|a@example\.com|a%40example\.com/)
  })
  it('still answers when the database does not, and names no morning', async () => {
    const t = await link(); w.breakDatabase()
    const html = await show({ done: '1', t })
    expect(html).toContain('You’re on the list.'); expect(html).toContain(COPY.en.first.someday); expect(html).not.toContain('class="paper'); expect(html).toContain(COPY.en.first.long)
    expect(await show({ t })).toContain('action="/api/confirm"')
  })
})
