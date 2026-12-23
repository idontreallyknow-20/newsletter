import { existsSync, statSync } from 'node:fs'
import Figure from '@/components/site/Figure'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import * as copies from '@/lib/copies'
import type { Copy } from '@/lib/copies'
import { issueSystemPrompt, issueUserPrompt, translationPrompt } from '@/lib/generation'
import { returnTo } from '@/lib/return-to'
import { settingsWarnings } from '@/lib/settings'
import type { DailyIssue } from '@/lib/archive'
import { covers, fitting, SCENES, type Cover } from '@/lib/covers'
import { coverMap } from '@/lib/cover-map'
import { ARTICLES } from '@/lib/articles'
import { fit } from '@/app/share/card'
import { PRINT } from '@/components/site/art/print'
import { describe as summary, summary as written } from '@/lib/describe'
import { figureLabel, frontPage, issueNumber, mainFigure, opening, plain, sentences, sourcesIn } from '@/lib/frontpage'
import * as sheet from '@/lib/import-rows'
import { morning } from '@/lib/morning'
import { printed } from '@/lib/printed'
import { normalizeQueued } from '@/lib/queue'
import { blocks, minutes } from '@/lib/reading'
import { byline, speaksAsI } from '@/lib/byline'
import { addDays, calendar, due } from '@/lib/run'
import { isSendDay } from '@/lib/schedule'
import { clockText, localMinutes, sunriseMinutes } from '@/lib/sun'
import { suggestEmail } from '@/lib/validate-email'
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
  it('a Chinese figure is counted in ten thousands, in its sentence too', () => {
    const n = (body: string) => { const x = issueNumber(issue({ body })); return [x?.figure, x?.text] }
    expect(n('加拿大11月新增24,000个就业岗位，这份报告很可能让央行再次加息。')).toEqual(['2.4万', '加拿大11月新增2.4万个就业岗位，这份报告很可能让央行再次加息。'])
    expect(n('加拿大11月新增24,317个就业岗位，这份报告很可能让央行再次加息。')[0]).toBe('24,317'); expect(n('Canada added 24,000 jobs in November, and the rate fell again that month.')[0]).toBe('24,000')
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

describe('the figure and the words beside it', () => {
  const pick = (subject: string, body: string) => { const n = issueNumber(issue({ subject, subjectZh: subject, body })); return n && [n.figure, n.label] }
  it.each([
    ['Inflation should drop today. Watch the core number', 'At 8:30 this morning Statistics Canada puts out the number, and it will very likely come in well under October\'s 3.1%. Almost all of it is gas.\n\nRBC Economics wrote on Friday that gasoline and furnace oil prices fell roughly 10 to 15% between October and November.', '10 to 15%', 'gasoline and furnace oil prices fell'],
    ['The Fed is set to hike after a month of job losses', 'The US lost 6,000 jobs in November, and the Federal Reserve is still expected to raise rates tomorrow.\n\nThe odd part is that the unemployment rate dropped to 4.0%, the lowest since January 2025.', '6,000', 'jobs the US lost in November'],
    ['Productivity jumped 4.9%, and workers got less of it', 'One quarter is noisy, and over the full year it is up 2.4%.\n\nAmerican workers turned out 4.9% more per hour last quarter, the fastest pace in six years.', '4.9%', 'more per hour last quarter'],
    ['加拿大和美国同日加息，只有一方还想再加', '加拿大央行把政策利率从2.5%上调到2.75%，这是连续第二次加息。', '2.5%到2.75%', '政策利率'],
    ['加拿大就业回暖，周三加息几成定局', '加拿大11月新增24,000个就业岗位，失业率降到6.4%。', '2.4万', '加拿大11月新增就业岗位'],
    ['Macklem警告AI债务风险，还叫你在家留点现金', '按照演讲里的数字，美国每年在建设 AI 上大约花 6000 亿美元。', '6000亿美元', '美国每年在建设 AI 上大约花'],
  ])('%s', (subject, body, figure, label) => { expect(pick(subject, body)).toEqual([figure, label]) })
  it('prints no figure that has nothing to do with the headline', () => {
    expect(pick('Nvidia’s new plan: keep owning the chips it ships', 'Also on Thursday, the House voted against the rule for the $1.15 trillion defence bill, Stars and Stripes reported.')).toBeNull()
  })
  it('reads as a phrase under its figure, and drops one that leans on another line', () => {
    expect(figureLabel('The US lost 6,000 jobs in November.', '6,000')).toBe('jobs the US lost in November')
    expect(figureLabel('Canada added 24,000 jobs in November.', '24,000')).toBe('jobs Canada added in November')
    expect(figureLabel('Yesterday the Bank of Canada quietly raised its policy rate to 2.75% and left the door open to more of the same.', '2.75%')).toBe(null)
  })
  it('never turns a fall into a rise by cutting the verb', () => { expect(figureLabel('Gasoline was up 30.9% from a year earlier.', '30.9%')).toMatch(/up/) })
})

describe('the headline on a share picture', () => {
  it('gets smaller only when it would reach the roofs, or when a long word would not fit', () => {
    const en = (t: string, width = 540) => fit(t, width, 345, [92, 80, 70, 62, 54], 0.94)
    expect(en('Inflation fell to 2.4%')).toBe(92); expect(en('Open weights versus closed labs, as an economics question')).toBe(70)
    expect(en('The CUSMA review and what tariffs do to an Ontario factory', 396)).toBe(70); expect(en('word '.repeat(90))).toBe(54); expect(en('Antidisestablishment', 440)).toBeLessThan(62)
    expect(fit('加拿大就业回暖，周三加息几成定局', 396, 260, [70, 58, 50], 1.22)).toBe(58)
  })
})

describe('the picture on the cover', () => {
  const week = [
    ['06', 'Canada\'s job gain sets up a rate hike Wednesday', 'queue'], ['07', 'Nvidia\'s late filing and OpenAI\'s stalled sales', 'streetcar'], ['08', 'The Fed is set to hike after a month of job losses', 'bank'],
    ['09', 'Productivity jumped 4.9%, and workers got less of it', 'loaf'], ['10', 'Canada and the US both hiked. Only one wants more', 'peaks'], ['13', 'Nvidia\'s new plan: keep owning the chips it ships', 'racks'],
    ['14', 'Inflation should drop today. Watch the core number', 'pump'], ['15', 'Inflation fell to 2.4%, and the core fell with it', 'balloon'], ['16', 'Macklem flags AI debt, and tells you to keep some cash', 'ledgers'], ['17', 'Nvidia stops selling China chips it\'s allowed to sell', 'gate'],
  ].map(([d, subject, want]) => ({ slug: d, date: `2026-12-${d}`, subject, body: d === '14' ? 'At 8:30 this morning Statistics Canada puts out November’s inflation number, and it will very likely come in well under October’s 3.1%.' : '', want }))
  it('gives every issue published so far a different one', () => {
    const m = coverMap(week)
    expect(week.map(i => m.get(i.slug))).toEqual(week.map(i => i.want))
    expect(m.size).toBe(week.length + ARTICLES.length); expect(new Set(m.values()).size).toBe(m.size)
  })
  it('never changes an issue’s picture when a newer one goes out', () => {
    for (let n = 1; n < week.length; n++) { const m = coverMap(week.slice(0, n)); for (const i of week.slice(0, n)) expect(m.get(i.slug)).toBe(i.want) }
  })
  it('stages a subject that comes back differently, and leaves a subject it does not know alone', () => {
    const m = covers(Array.from({ length: 4 }, (_, i) => ({ slug: `${i}`, date: `2027-01-0${i + 1}`, title: 'Inflation cooled again', lead: '' })))
    expect(new Set(m.values()).size).toBe(4)
    expect(fitting('A quiet Tuesday')).toEqual([]); expect(covers([{ slug: 'x', date: '2027-01-01', title: 'A quiet Tuesday', lead: '' }]).size).toBe(0)
  })
  it('has every drawing on disk, each a small file', () => {
    for (const c of Object.keys(SCENES) as Cover[]) for (const p of PRINT[c]) { const f = `public/art/${c}-${p}.svg`; expect(existsSync(f), f).toBe(true); expect(statSync(f).size).toBeLessThan(24_000) }
  })
})

describe('the line under a headline', () => {
  const body = 'Yields closed above 5% on Monday for the first time in two weeks, [Babypips](https://www.babypips.com/news/a-very-long-address-2026-12-21) reported. Renewals feel it.\n\n## Next\n\nMore.'
  const lead = (previewText: string) => issue({ body, previewText })
  it('an inbox and a page never show half a web address', () => {
    expect(opening(body)).toBe('Yields closed above 5% on Monday for the first time in two weeks, Babypips reported. Renewals feel it.')
    expect(normalizeQueued({ subject: 'S', bodyMarkdown: body + ' pad'.repeat(60) })!.previewText).not.toMatch(/[[\]]|http/)
    const cutInside = body.slice(0, 100)
    expect(cutInside).toContain('](https'); expect(written(lead(cutInside), 'en')).toBeNull()
    expect(summary(lead(cutInside), 'en')).toMatch(/^Yields closed .*Babypips reported/); expect(summary(lead(cutInside), 'en')).not.toMatch(/[[\]]|http/)
  })
  it('an issue that opens with a heading is described by the words under it', () => {
    const headed = issue({ body: `## Heading\n\n${body}`, previewText: opening(body) })
    expect(written(headed, 'en')).toBeNull(); expect(summary(headed, 'en')).toBe(summary(lead(opening(body)), 'en'))
  })
  it('the page says its first lines once, and keeps a summary someone wrote', () => {
    expect(written(lead(opening(body)), 'en')).toBeNull()
    expect(written(lead('What a 5% yield does to a renewal'), 'en')).toBe('What a 5% yield does to a renewal'); expect(summary(lead('What a 5% yield does to a renewal'), 'en')).toBe('What a 5% yield does to a renewal')
  })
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

describe('an old AI draft that says “I”', () => {
  it('names both writers when the two editions have different ones', () => {
    const by = (writtenBy: 'owner' | 'ai', writtenByZh: 'owner' | 'ai') => [byline({ writtenBy, writtenByZh }, 'en'), byline({ writtenBy, writtenByZh }, 'zh')]
    expect(by('ai', 'ai')).toEqual(['by', 'by']); expect(by('owner', 'owner')).toEqual(['byLong', 'byLong'])
    expect(by('ai', 'owner')).toEqual(['by', 'byChinese']); expect(by('owner', 'ai')).toEqual(['byLong', 'byTranslated'])
  })

  it('says whose “I” it is, and no other issue does', () => {
    expect(speaksAsI('2026-12-15', 'I was half right.')).toBe(true); expect(speaksAsI('2026-12-15', '我只说对了一半。')).toBe(true)
    for (const [d, b] of [['2026-12-22', 'I was half right.'], ['2026-12-15', 'He said “I was wrong” about AI.'], ['2026-12-15', '我们看到，我国出口在涨。']]) expect(speaksAsI(d, b)).toBe(false)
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
  it('from 7:00 with nothing sent the clock counts to tomorrow, and after noon today is a miss', () => {
    const dates = ['2026-12-17'], day = '2026-12-18', at = (hour: number, sent = dates) => { const d = due(sent, day, hour), c = calendar(sent, day, d.next, d.over); return [d.next.slice(8), kinds(c)[day], c.missed] }
    expect([at(6), at(7), at(11), at(12), at(23)]).toEqual([['18', 'next', 0], ['19', 'today', 0], ['19', 'today', 0], ['19', 'missed', 1], ['19', 'missed', 1]])
    expect(at(8, [day, ...dates])).toEqual(['19', 'issue', 0])
  })
  it('a day the schedule never sends is a plain day, and the next issue is on a day it does', () => {
    const weekdays = (d: string) => isSendDay('weekdays', d), dates = ['2026-12-16', '2026-12-17']
    const at = (day: string, hour: number, sends = weekdays) => { const d = due(dates, day, hour, sends), c = calendar(dates, day, d.next, d.over, 5, sends); return { next: d.next, missed: c.missed, k: kinds(c), end: c.days.at(-1)!.date } }
    const sat = at('2026-12-19', 14)
    expect([sat.next, sat.missed, sat.k['2026-12-18'], sat.k['2026-12-19'], sat.k['2026-12-20'], sat.k['2026-12-21'], sat.end]).toEqual(['2026-12-21', 1, 'missed', 'rest', 'ahead', 'next', '2026-12-26'])
    const tue = at('2026-12-22', 6); expect([tue.next, tue.missed, tue.k['2026-12-19'], tue.k['2026-12-20'], tue.k['2026-12-21']]).toEqual(['2026-12-22', 2, 'rest', 'rest', 'missed'])
    expect(at('2026-12-18', 8).next).toBe('2026-12-21'); expect(at('2026-12-18', 8).k['2026-12-18']).toBe('today')
    const never = at('2026-12-19', 6, () => false); expect([never.next, never.missed, never.k['2026-12-18'], Object.values(never.k).includes('next')]).toEqual(['', 0, 'rest', false])
  })
  it('is empty before the first issue', () => { expect(calendar([], '2026-12-10', '2026-12-11')).toEqual({ days: [], missed: 0 }) })
})

describe('a chart', () => {
  it('prints its numbers as exactly as the page above it does', () => {
    const said = (slug: string) => [...renderToStaticMarkup(Figure({ figure: ARTICLES.find(a => a.slug === slug)!.figure, id: 'f' })).matchAll(/<text[^>]*>([^<]*)</g)].map(m => m[1])
    const rate = said('bank-of-canada-rate-path-ontario-households')
    expect(rate.filter(t => t.endsWith('%'))).toEqual(['1%', '2%', '3%', '4%', '5%', '2.25%', '1%', '2%', '3%', '4%', '5%', '2.25%']) // the wide chart, then the phone's
    for (const a of ARTICLES) for (const t of said(a.slug)) expect([a.slug, t]).toEqual([a.slug, expect.stringMatching(/^[^.]*(?:\.\d{1,2}(?!\d))?[^.]*$/)])
  })
})

describe('did you mean', () => {
  it('leaves a real national mailbox alone and still catches a slip', () => {
    for (const d of 'yahoo.fr yahoo.de yahoo.es yahoo.it yahoo.in yahoo.co.uk yahoo.com.cn hotmail.fr hotmail.de hotmail.it hotmail.es hotmail.co.uk live.fr live.de live.nl live.co.uk outlook.fr outlook.de outlook.es outlook.jp outlook.in protonmail.ch'.split(' ')) expect([d, suggestEmail(`ada@${d}`)]).toEqual([d, null])
    for (const [typed, meant] of [['gmial.com', 'gmail.com'], ['hotmial.com', 'hotmail.com'], ['yahoo.con', 'yahoo.com'], ['outlok.com', 'outlook.com'], ['hotmail.cm', 'hotmail.com']]) expect(suggestEmail(`ada@${typed}`)).toBe(`ada@${meant}`)
  })
})

describe('Toronto sunrise', () => {
  // Published times, to the minute: timeanddate.com for Toronto.
  it.each([['2026-12-22', '7:48 AM'], ['2026-06-21', '5:36 AM']])('%s', (d, t) => { expect(clockText(sunriseMinutes(d))).toBe(t) })
  it('knows the preview job moves with the clocks', () => { expect(clockText(localMinutes('2026-12-22', 540))).toBe('4:00 AM'); expect(clockText(localMinutes('2026-07-01', 540))).toBe('5:00 AM') })
})

describe('is the next issue going out?', () => {
  const on = { autosend_enabled: 'true', schedule_frequency: 'daily', schedule_day: '1' }
  const item = (o: Partial<PreviewItem> = {}): PreviewItem => ({ issueDate: '2026-12-22', source: 'database', subject: 'S', previewText: '', words: 600, hasZh: true, previewSentAt: '2026-12-22T09:02:00Z', skipped: false, sent: false, blocker: null, reason: null, tooLongKb: null, html: 'x', zhHtml: null, draftId: 1, zhDraftId: null, writtenBy: 'ai', authorKnown: true, changed: false, zhStale: false, ...o })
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
    ['no run left before noon', ask('2026-12-22T14:05:00Z', [item()]), 'late'],
    ['no run left, and the preview never came', ask('2026-12-22T14:05:00Z', [item({ previewSentAt: null, blocker: 'held' })]), 'late'],
    ['a send that reached nobody is not out', ask('2026-12-22T12:30:00Z', [item()], { issueDate: '2026-12-22', status: 'failed', sentAt: '2026-12-22T12:02:00Z' }), 'failed'],
    ['something else was sent after it', ask('2026-12-22T15:00:00Z', [item({ sent: true, blocker: 'x' })], { issueDate: null, status: 'sent', sentAt: '2026-12-22T14:30:00Z' }), 'out'],
  ])('%s', (_n, m, state) => { expect(m.state).toBe(state); expect(m.date).toBe('2026-12-22') })

  it('never promises a send when no run is left', () => {
    const soon = /goes out|going out|before \d|tries them again/i, after = '2026-12-22T14:05:00Z', partial = { issueDate: '2026-12-22', status: 'partial', sentAt: '2026-12-22T12:02:00Z' }
    for (const m of [ask(after, [item()]), ask(after, [item({ source: 'github' })]), ask(after), ask(after, [item({ sent: true })], partial)]) expect(`${m.title}. ${m.line}`).not.toMatch(soon)
  })
  it('a failed send says what happens next', () => {
    const own = { issueDate: '2026-12-22', status: 'failed', sentAt: '2026-12-22T12:02:00Z' }
    expect(ask('2026-12-22T12:30:00Z', [item()], own).line).toMatch(/next run tries again/); expect(ask('2026-12-22T14:30:00Z', [item()], own).line).toMatch(/last run of the morning is over/)
    expect(ask('2026-12-22T12:30:00Z', [item({ blocker: 'Automatic sending is switched off.' })], own).line).not.toMatch(/tries again/)
  })
  it('says it is going out only while a run is on it', () => {
    const own = (lockUntil: string | null) => ({ issueDate: '2026-12-22', status: 'sending', sentAt: '2026-12-22T12:02:00Z', lockUntil }), at = '2026-12-22T12:03:00Z', sent = [item({ sent: true })]
    expect(ask(at, sent, own('2026-12-22T12:03:30Z')).title).toBe('Going out now')
    for (const lock of ['2026-12-22T12:02:30Z', null]) { const m = ask(at, sent, own(lock)); expect([m.title, m.state]).toEqual(['Not everyone has it', 'partial']); expect(m.line).toMatch(/next run tries them again/) }
  })
  it('written the night before: ready, and it says when the preview comes', () => {
    const m = ask('2026-12-22T03:00:00Z', [item({ issueDate: '2026-12-22', previewSentAt: null })])
    expect([m.date, m.state]).toEqual(['2026-12-22', 'ready']); expect(m.line).toMatch(/preview comes around 4:00 AM/)
  })
  it('without AI drafts there are two stops, not three on top of each other', () => {
    const at = ask(six, [], null, { ...on, ai_drafts: 'false' }).stops.map(s => s.at); expect(at).toEqual([240, 420]); expect(ask(six).stops).toHaveLength(3)
  })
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
  const { importRows } = sheet, status = (row: Record<string, string>) => importRows([{ email: 'a@example.com', ...row }])[0].status
  const all = (rows: Record<string, string>[], is: string) => { for (const row of rows) expect([row, status(row)]).toEqual([row, is]) }
  it('hears a no in every way a file can say it', () => {
    all([{ email_disabled: 'true' }, { 'Accepts Email Marketing': 'no' }, { 'marketing consent': 'No' }, { newsletter: 'no' }, { 'Subscribed?': 'no' }, { 'Email opt-in': 'no' }, { 'do not email': 'yes' }, { is_active: 'false' }, { is_active: 'f' },
      { suppressed: 'yes' }, { cancelled_at: '2026-03-02' }, { 状态: '已退订' }, { notes: 'Unsubscribed in March' }, { tags: 'vip, opted out' }, { comment: 'asked to be removed' }, { isSubscribed: 'FALSE' }, { consent: 'withdrawn' }, { 是否订阅: '否' }, { statut: 'Désabonné' }, { frequency: 'never' }, { 'Unsubscribed from all email': 'true' }, { 'Email Marketing Status': 'Never subscribed' }], 'unsubscribed')
    all([{ notes: 'Bounced twice' }, { 'email bounced': 'yes' }], 'bounced'); all([{ notes: 'Marked us as spam' }], 'complained')
  })
  it('and does not make one up', () => {
    all([{ email_disabled: 'false' }, { 'accepts email marketing': 'yes' }, { 'do not email': 'no' }, { is_active: 't' }, { cancelled_at: '' }, { 状态: '已订阅' }, { notes: 'Met at the fair, never unsubscribed' }, { 'accepts sms marketing': 'no' }, { 'sms status': 'unsubscribed' }, { 'order status': 'cancelled' }, { 'cancelled orders': '2' },
      { 'mailing address': 'No. 5 Main Street' }, { 'consent source': 'none' }, { notes: 'https://x.test/unsubscribe?u=1' }, { 'newsletter name': 'None' }, { 'tax exempt': 'no' }, { 'soft bounce count': '1' }, { name: 'Spam Smith' }, { marketing: 'University fair' }, { unsubscribed_at: '0000-00-00 00:00:00' }], 'active')
  })
  const open = (text: string | Uint8Array) => sheet.openSheet(typeof text === 'string' ? new TextEncoder().encode(text) : text)
  it('names the columns it made nothing of', async () => {
    expect((await open('Email,First Name,Favourite Colour,Newsletter,Notes,Empty\na@example.com,A,blue,yes,likes tea,\n')).unused).toEqual(['Favourite Colour', 'Notes'])
    expect((await open('Email,Notes\na@example.com,likes tea\nb@example.com,unsubscribed\n')).unused).toEqual([])
  })
  it('a quotation mark that never closes is reported, and so is a row that does not line up', async () => {
    const s = await open('email,name\na@example.com,A\nb@example.com,"B\nc@example.com,C\nd@example.com,D\n')
    expect(s.rows.map(r => r.email)).toEqual(['a@example.com', 'b@example.com']); expect(s.problems).toEqual([expect.stringMatching(/row 3.*never closed/)]); expect(s.broken).toBe(true) // what it swallowed may say somebody left
    expect((await open('email,name,status\na@example.com,A\n,B,\n')).problems).toEqual([expect.stringMatching(/Row 2 .*fewer/), expect.stringMatching(/1 row has no email/)])
    expect(await open('email\na@example.com\n')).toMatchObject({ problems: [], broken: false })
  })
  it('a file from an old Excel keeps its accents', async () => {
    expect((await open(Uint8Array.from('email,name\na@example.com,Ren\xe9e C\xf4t\xe9\n', c => c.charCodeAt(0)))).rows[0].name).toBe('Renée Côté')
    expect((await open('\ufeffemail,name\na@example.com,Renée 王\n')).rows[0]).toMatchObject({ email: 'a@example.com', name: 'Renée 王' })
  })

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
  it('the strictest answer in a row wins, whatever the column is called', () => {
    const status = (row: Record<string, string>) => importRows([{ email: 'a@example.com', ...row }])[0].status
    expect(status({ 'subscription status': 'Unsubscribed' })).toBe('unsubscribed'); expect(status({ status: 'active', 'email status': 'Hard bounced' })).toBe('bounced')
    expect(status({ status: 'Active', 'marked as spam': 'yes', unsubscribed: 'yes' })).toBe('complained'); expect(status({ 'email marketing': 'Unsubscribed' })).toBe('unsubscribed')
    expect(status({ subscriber_status: 'non-subscribed' })).toBe('archived'); expect(status({ 'subscription status': 'Subscribed', state: 'Ontario', bounced_at: '' })).toBe('active')
  })
  it('reads "left" out of whatever the other service called it', () => {
    const status = (row: Record<string, string>) => importRows([{ email: 'a@example.com', ...row }])[0].status
    for (const row of [{ unsubscribed_at: '2026-01-02' }, { 'unsub time': '1767312000' }, { 'opted out': 'yes' }, { optout: 'x' }, { 'opt-out date': '2025-05-01' }, { subscribed: 'false' }, { 'opt in': 'no' }]) expect([row, status(row as unknown as Record<string, string>)]).toEqual([row, 'unsubscribed'])
    for (const row of [{ unsubscribed_at: '' }, { unsubscribed: 'false' }, { opted_out: 'No' }, { subscribed: 'true' }, { unsubscribe_link: 'https://x.test/u' }]) expect([row, status(row as unknown as Record<string, string>)]).toEqual([row, 'active'])
  })
})

describe('coming back after signing in', () => {
  it('keeps the page and its query', () => { expect(returnTo('/compose/en?date=2026-12-23&own=1')).toBe('/compose/en?date=2026-12-23&own=1') })
  it('never leaves the site', () => {
    for (const from of ['/\t/evil.com', '/\n/evil.com', '//evil.com', '/\\evil.com', '/\t\\evil.com', 'https://evil.com', 'javascript:alert(1)', '/..//evil.com', '/.//evil.com', '', null]) {
      expect([from, new URL(returnTo(from), 'https://brief.test/login').origin]).toEqual([from, 'https://brief.test'])
    }
  })
  it('the sign-in redirect carries the query', async () => {
    vi.stubEnv('DASHBOARD_PASSWORD', 'x')
    const { middleware } = await import('@/middleware'), { NextRequest } = await import('next/server')
    const to = new URL((await middleware(new NextRequest('https://brief.test/compose/en?draft=7'))).headers.get('location')!)
    vi.unstubAllEnvs()
    expect([to.pathname, to.searchParams.get('from')]).toEqual(['/login', '/compose/en?draft=7'])
  })
})

describe('words typed and not saved', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) }, removeItem: (k: string) => { m.delete(k) }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size } } }
  const copy = (o: Partial<Copy> = {}): Copy => ({ id: null, date: '2026-12-23', base: null, at: '2026-12-22T20:00:00.000Z', subject: 'S', previewText: '', body: 'words', writtenBy: 'owner', ...o })

  it('each day and each draft keeps its own', () => {
    const s = store(), thu = copy(), fri = copy({ date: '2026-12-24', body: 'other' }), loose = copy({ date: null, id: 4, body: 'loose' })
    for (const c of [thu, fri, loose]) copies.keep(s, copies.keyFor('en', c), c)
    expect([thu, fri, loose].map(c => copies.read(s, copies.keyFor('en', c))?.body)).toEqual(['words', 'other', 'loose'])
    expect(copies.others(s, 'en', copies.keyFor('en', thu)).map(o => o.copy.body).sort()).toEqual(['loose', 'other'])
    expect(copies.others(s, 'zh', '')).toEqual([])
  })
  it('two tabs on one draft: saving in one never drops the other’s words', () => {
    const s = store(), at = { id: null, date: '2026-12-23' }, a = copies.keyFor('en', at, 'a'), b = copies.keyFor('en', at, 'b')
    copies.keep(s, b, copy({ body: 'typed in B' })); copies.keep(s, a, copy({ body: 'typed in A' })); copies.saved(s, a, copy({ body: 'typed in A' }))
    expect([copies.read(s, a), copies.read(s, b)?.body]).toEqual([null, 'typed in B'])
    expect(copies.pickUp(s, a, new Set(['a', 'b']))).toBeNull(); expect(copies.elsewhere(s, a)).toHaveLength(1) // B is still open
    expect(copies.pickUp(s, a, new Set(['a']))?.body).toBe('typed in B'); expect([copies.read(s, a)?.body, copies.read(s, b)]).toEqual(['typed in B', null]) // B is closed
    copies.saved(s, a, copy({ body: 'typed in B' })); expect(s.length).toBe(0)
  })
  it('several closed tabs: the newest comes back, the others wait', () => {
    const s = store(), at = { id: 4, date: null }, key = copies.keyFor('en', at, 'now')
    for (const [tab, body, when] of [['x', 'old', '1'], ['y', 'new', '3'], ['z', 'middle', '2']]) copies.keep(s, copies.keyFor('en', at, tab), copy({ ...at, body, at: when }))
    copies.keep(s, copies.keyFor('en', { id: 41, date: null }, 'x'), copy({ id: 41, date: null, body: 'another draft' }))
    expect(copies.pickUp(s, key, new Set())?.body).toBe('new'); expect(copies.aside(s, key).map(c => c.body)).toEqual(['middle', 'old'])
    expect(copies.others(s, 'en', key).map(o => o.copy.body)).toEqual(['another draft'])
  })
  it('moved aside, they come back one by one', () => {
    const s = store(), key = copies.keyFor('en', copy())
    copies.setAside(s, key, copy({ body: 'first' })); copies.setAside(s, key, copy({ body: 'second' })); copies.setAside(s, key, copy({ body: ' ', subject: '' }))
    expect([copies.takeAside(s, key)?.body, copies.takeAside(s, key)?.body, copies.takeAside(s, key)]).toEqual(['second', 'first', null])
    expect(s.length).toBe(0)
  })
  it('the one copy an older version kept is moved to its own day, not dropped', () => {
    const s = store(); s.setItem('brief-write-en', JSON.stringify({ id: 3, subject: 'Old', previewText: '', body: 'kept', issueDate: '2026-12-23', writtenBy: 'owner' }))
    copies.adopt(s, 'en')
    expect(copies.read(s, 'brief-write-en-2026-12-23')).toMatchObject({ id: 3, body: 'kept' }); expect(s.getItem('brief-write-en')).toBeNull()
  })
})

describe('what the AI writer is told', () => {
  it('never speaks as Joseph, and never gives buy or sell advice', () => {
    const all = issueSystemPrompt('Daily Brief') + issueUserPrompt({ dateLabel: 'x', topic: 'x', withSearch: true })
    expect(all).toMatch(/never write in the first person/i); expect(all).toMatch(/never tell anyone to buy, sell/i)
    expect(all).not.toMatch(/say what you think|what to do with this/i)
    expect(translationPrompt('s', 'b')).not.toMatch(/first-person voice/)
  })
})

describe('setup that cannot work', () => {
  it('a from address on somebody else’s domain is called out', () => {
    const says = (from_email: string) => settingsWarnings({ from_email }).some(w => /personal mailbox/.test(w.message))
    expect([says('joe@gmail.com'), says('joe@yahoo.ca'), says('brief@example.com'), says('hi@notgmail.com')]).toEqual([true, true, false, false])
  })
})
