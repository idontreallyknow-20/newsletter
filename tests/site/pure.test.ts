import { describe, expect, it } from 'vitest'
import type { DailyIssue } from '@/lib/archive'
import { describe as summary } from '@/lib/describe'
import { frontPage, mainFigure, plain, sentences } from '@/lib/frontpage'
import { importRows } from '@/lib/import-rows'
import { morning } from '@/lib/morning'
import { printed } from '@/lib/printed'
import { blocks, minutes } from '@/lib/reading'
import { addDays, calendar } from '@/lib/run'
import { clockText, localMinutes, sunriseMinutes } from '@/lib/sun'
import type { PreviewItem } from '@/app/api/preview/route'

const issue = (o: Partial<DailyIssue> = {}): DailyIssue => ({
  date: '2026-12-17', slug: 'a', subject: 'Rates', subjectZh: null, hasZh: false, writtenBy: 'ai', writtenByZh: 'ai', bodyZh: null, previewText: null, previewTextZh: null,
  body: 'The Bank held today.\n\n## What happened\n\nThe policy rate stayed at 2.25% for a third straight meeting in Ottawa. Tiff Macklem said “we have room to wait and see” on Wednesday.\n\nThat hits **term premium**, which means the extra yield lenders ask for on long loans.\n\n## The takeaway\n\nWatch January 27. Then check your renewal date.', ...o,
})

describe('the front page is cut from issues, never written', () => {
  it('uses only words the issue printed', () => {
    const f = frontPage([issue()])!, all = plain(issue().body)
    expect(f.numbers.map(n => n.figure)).toEqual(['2.25%'])
    expect(f.quote?.quote).toBe('we have room to wait and see')
    expect(f.takeaway).toEqual(['Watch January 27.', 'Then check your renewal date.'])
    for (const s of [f.numbers[0].text, f.quote!.source, ...f.takeaway, f.words[0].term, f.words[0].meaning]) expect(all).toContain(s)
  })
  it('prints nothing when there is nothing', () => { expect(frontPage([])).toBeNull() })
  it('leaves out a figure it cannot place', () => {
    expect(mainFigure('It went from 1% to 2% to 3% to 4% to 5% and 6% and 7%.')).toBeNull()
    expect(mainFigure('Nothing changed.')).toBeNull()
  })
  it('does not cut a sentence at an abbreviation', () => { expect(sentences('The U.S. economy grew. It was slow.')).toEqual(['The U.S. economy grew.', 'It was slow.']) })
})

describe('reading page', () => {
  it('puts a word beside the paragraph that uses it', () => {
    const b = blocks(issue().body)
    expect(b.filter(x => x.notes.length).map(x => x.notes[0].term)).toEqual(['term premium'])
    expect(b.filter(x => x.figure)).toHaveLength(1)
  })
  it('counts Chinese by character', () => { expect(minutes('字'.repeat(1200))).toBe(3); expect(minutes('word '.repeat(690))).toBe(3); expect(minutes('')).toBe(1) })
  it('describes an issue without markdown, cut at a word', () => {
    const d = summary(issue({ body: `${'Prices rose **again** and [again](https://x.example). '.repeat(8)}\n\nMore` }), 'en')
    expect(d).not.toMatch(/[*[\]]|https/); expect(d.length).toBeLessThanOrEqual(156); expect(d).toMatch(/\w…$/)
  })
})

describe('typeset quotes', () => {
  it.each([
    [`"Wait," he said. It's the banks' call.`, '“Wait,” he said. It’s the banks’ call.'],
    [`('quoted')`, '(‘quoted’)'],
    ['他说"再等等"。', '他说“再等等”。'],
    ['no quotes', 'no quotes'],
  ])('%s', (a, b) => { expect(printed(a)).toBe(b) })
})

describe('the calendar', () => {
  it('shows a morning with no issue as a miss, but not today', () => {
    const c = calendar(['2026-12-06', '2026-12-07', '2026-12-09'], '2026-12-10')
    expect(c.missed).toBe(1)
    const day = (d: string) => c.months[0].days.find(x => x.date === d)!.kind
    expect([day('2026-12-05'), day('2026-12-06'), day('2026-12-08'), day('2026-12-10'), day('2026-12-11')]).toEqual(['before', 'issue', 'missed', 'today', 'ahead'])
  })
  it('crosses a year, newest month first', () => { expect(calendar(['2026-12-30'], '2027-01-02').months.map(m => m.key)).toEqual(['2027-01', '2026-12']); expect(addDays('2026-12-31', 1)).toBe('2027-01-01') })
  it('is empty before the first issue', () => { expect(calendar([], '2026-12-10')).toEqual({ months: [], missed: 0 }) })
})

describe('Toronto sunrise', () => {
  // Published times, to the minute: timeanddate.com for Toronto.
  it.each([['2026-12-22', '7:48 AM'], ['2026-06-21', '5:36 AM']])('%s', (d, t) => { expect(clockText(sunriseMinutes(d))).toBe(t) })
  it('knows the preview job moves with the clocks', () => { expect(clockText(localMinutes('2026-12-22', 540))).toBe('4:00 AM'); expect(clockText(localMinutes('2026-07-01', 540))).toBe('5:00 AM') })
})

describe('is the next issue going out?', () => {
  const on = { autosend_enabled: 'true', schedule_frequency: 'daily', schedule_day: '1' }
  const item = (o: Partial<PreviewItem> = {}): PreviewItem => ({ issueDate: '2026-12-22', source: 'database', subject: 'S', previewText: '', words: 600, hasZh: true, previewSentAt: '2026-12-22T09:02:00Z', skipped: false, sent: false, blocker: null, tooLongKb: null, html: 'x', zhHtml: null, draftId: 1, zhDraftId: null, writtenBy: 'ai', authorKnown: true, changed: false, zhStale: false, ...o })
  const six = '2026-12-22T11:00:00Z'
  const ask = (now: string, items: PreviewItem[] = [], latest: Parameters<typeof morning>[0]['latest'] = null, settings: Record<string, string> = on) => morning({ now: new Date(now), settings, items, latest })

  it.each([
    ['ready at 6', ask(six, [item()]), 'ready'],
    ['between 7 and 8', ask('2026-12-22T12:10:00Z', [item()]), 'due'],
    ['skipped', ask(six, [item({ skipped: true, blocker: 'x' })]), 'skipped'],
    ['preview never arrived', ask(six, [item({ previewSentAt: null, blocker: 'held' })]), 'held'],
    ['only on GitHub', ask(six, [item({ source: 'github', previewSentAt: null, blocker: 'x' })]), 'found'],
    ['writer still has time', ask('2026-12-22T08:00:00Z'), 'waiting'],
    ['writer is late', ask(six), 'missing'],
    ['switched off', ask(six, [item()], null, { ...on, autosend_enabled: 'false' }), 'off'],
    ['out', ask('2026-12-22T12:30:00Z', [item({ sent: true })], { issueDate: '2026-12-22', status: 'sent', sentAt: '2026-12-22T12:02:00Z' }), 'out'],
    ['some missed it', ask('2026-12-22T12:30:00Z', [item({ sent: true })], { issueDate: '2026-12-22', status: 'partial', sentAt: '2026-12-22T12:02:00Z' }), 'partial'],
    ['a send that reached nobody is not out', ask('2026-12-22T12:30:00Z', [item()], { issueDate: '2026-12-22', status: 'failed', sentAt: '2026-12-22T12:02:00Z' }), 'due'],
  ])('%s', (_n, m, state) => { expect(m.state).toBe(state); expect(m.date).toBe('2026-12-22') })

  it('talks about tomorrow after noon, and says today was missed', () => {
    const m = ask('2026-12-22T18:00:00Z', [item()])
    expect([m.date, m.tomorrow, m.missedToday, m.state]).toEqual(['2026-12-23', true, true, 'waiting'])
  })
  it('does not call a Saturday a miss on a weekday schedule', () => {
    const m = ask('2026-12-26T18:00:00Z', [], null, { ...on, schedule_frequency: 'weekdays' })
    expect([m.missedToday, m.state]).toEqual([false, 'rest'])
  })
})

describe('importing a spreadsheet', () => {
  it('carries every column that decides who gets mail', () => {
    expect(importRows([
      { email: 'a@example.com', name: 'A', status: 'unsubscribed', language: 'zh', frequency: 'daily' },
      { 'email address': 'b@example.com', 'first name': 'B', 'last name': 'C', status: 'Cleaned' },
      { email: "'=d@example.com", status: 'inactive' }, { email: 'e@example.com' }, { email: ' ', name: 'nobody' },
    ])).toEqual([
      { email: 'a@example.com', name: 'A', status: 'unsubscribed', language: 'zh', frequency: 'daily' },
      { email: 'b@example.com', name: 'B C', status: 'bounced', language: 'en', frequency: 'weekly' },
      { email: '=d@example.com', name: '', status: 'archived', language: 'en', frequency: 'weekly' },
      { email: 'e@example.com', name: '', status: 'active', language: 'en', frequency: 'weekly' },
    ])
  })
})
