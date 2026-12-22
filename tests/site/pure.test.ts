import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { DailyIssue } from '@/lib/archive'
import { COPY, SKY } from '@/lib/copy'
import { describe as summary } from '@/lib/describe'
import { frontPage, issueNumber, mainFigure, plain, sentences, sourcesIn } from '@/lib/frontpage'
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
    const f = frontPage([issue()])!, n = issueNumber(issue())!, all = plain(issue().body)
    expect(n.figure).toBe('2.25%')
    expect(f.takeaway).toEqual(['Watch January 27.', 'Then check your renewal date.'])
    for (const s of [n.text, ...f.takeaway, f.words[0].term, f.words[0].meaning]) expect(all).toContain(s)
  })
  it('prints nothing when there is nothing', () => { expect(frontPage([])).toBeNull() })
  it('does not print a forecast as the figure', () => {
    expect(issueNumber(issue({ body: 'The Bank expects growth of 4% in the year after next in most provinces. The rate that banks pay for overnight money was 2.25% in November.' }))?.figure).toBe('2.25%')
    expect(issueNumber(issue({ body: 'No figures here.' }))).toBeNull()
  })
  it('lists each linked page once, and only web pages', () => {
    expect(sourcesIn('[A **b**](https://www.bank.example/x) and [again](https://www.bank.example/x), [mail](mailto:a@b.example), ![pic](https://p.example/i.png)')).toEqual([{ label: 'A b', href: 'https://www.bank.example/x', host: 'bank.example' }])
  })
  it('leaves out a figure it cannot place', () => {
    expect(mainFigure('It went from 1% to 2% to 3% to 4% to 5% and 6% and 7%.')).toBeNull()
    expect(mainFigure('Nothing changed.')).toBeNull()
  })
  it('does not cut a sentence at an abbreviation', () => { expect(sentences('The U.S. economy grew. It was slow.')).toEqual(['The U.S. economy grew.', 'It was slow.']) })
})

describe('reading page', () => {
  it('names its headings, for the list beside the text', () => {
    expect(blocks(issue().body).flatMap(b => b.heading ?? [])).toEqual(['What happened', 'The takeaway'])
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
  const kinds = (c: ReturnType<typeof calendar>) => Object.fromEntries(c.days.map(d => [d.date, d.kind]))
  it('shows a morning with no issue as a miss, but not today', () => {
    const c = calendar(['2026-12-06', '2026-12-07', '2026-12-09'], '2026-12-10', '2026-12-11'), k = kinds(c)
    expect(c.missed).toBe(1)
    expect(c.days).toHaveLength(7)
    expect([k['2026-12-06'], k['2026-12-08'], k['2026-12-10'], k['2026-12-11'], k['2026-12-12']]).toEqual(['issue', 'missed', 'today', 'next', 'ahead'])
  })
  it('counts misses in weeks it no longer shows', () => {
    const c = calendar(['2026-10-01'], '2026-12-10', '2026-12-11')
    expect(c.days).toHaveLength(35); expect(c.days[0].kind).toBe('missed'); expect(c.missed).toBe(69)
  })
  it('crosses a year in whole weeks', () => {
    const c = calendar(['2026-12-30'], '2027-01-02', '2027-01-03')
    expect([c.days[0].date, c.days.at(-1)!.date, c.missed]).toEqual(['2026-12-27', '2027-01-09', 2]); expect(kinds(c)['2026-12-29']).toBe('before'); expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('is empty before the first issue', () => { expect(calendar([], '2026-12-10', '2026-12-11')).toEqual({ days: [], missed: 0 }) })
})

describe('the Chinese title face', () => {
  it('holds every character the titles use', () => {
    const cut = new Set(readFileSync('app/fonts/song.txt', 'utf8')), t = COPY.zh
    const titles = [t.run.title, t.editions.title, t.who.title, t.close.title, t.archive.title, SKY.zh.english, '每天早上7点前'].join('')
    expect([...new Set(titles)].filter(c => /[^\x00-\x7f]/.test(c) && !cut.has(c))).toEqual([])
  })
})
