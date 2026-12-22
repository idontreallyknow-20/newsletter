// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Header from '@/components/site/Header'
import { ArchivePage } from '@/components/site/pages'
import { COPY, SKY } from '@/lib/copy'
import { asked, choose, fold, matcher, unbroken } from '@/lib/find'
import { held } from '@/lib/reading'
import { relabelled } from '@/lib/printed'

const css = readFileSync('app/site.css', 'utf8'), said = (lang: 'en' | 'zh') => JSON.stringify([COPY[lang], SKY[lang]]) + Object.values(COPY[lang]).flatMap(v => Object.values(v)).map(String).join(' ')
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('one name for one thing', () => {
  it('the long pieces are explainers everywhere', () => {
    for (const f of ['lib/copy.ts', 'app/(en)/about/page.tsx', 'app/(en)/issues/page.tsx', 'app/share/[...name]/route.ts', 'app/feed.xml/route.ts']) expect([f, /long[ -]reads?\b|长文/i.test(readFileSync(f, 'utf8'))]).toEqual([f, false])
    expect(COPY.en.issue.long).toBe('Explainer'); expect(COPY.zh.issue.long).toMatch(/^专题/)
  })
  it('what waits for a yes is a draft', () => { expect(said('en')).not.toMatch(/finished issue/i) })
  it('the last part of an AI draft is called what the front page calls it, and nothing else is touched', () => {
    expect(relabelled('## The takeaway\nBuy less.\n\nThe takeaway is this.')).toBe('## What to watch\nBuy less.\n\nThe takeaway is this.')
    expect(['## 要点', '## 总结\r', '### 我的建议 '].map(relabelled)).toEqual(['## 接下来看什么', '## 接下来看什么\r', '### 接下来看什么'])
    expect(relabelled('## The takeaway from June')).toBe('## The takeaway from June')
    expect(readFileSync('lib/archive.ts', 'utf8')).toContain("by === 'ai' ? relabelled(clean(s)) : clean(s)")
    expect(readFileSync('lib/generation.ts', 'utf8') + readFileSync('docs/routine-prompt.md', 'utf8')).not.toMatch(/## (?:The takeaway|要点|总结|我的建议)/)
  })
})

describe('what the site promises', () => {
  it('no time to the minute for a send that takes some of an hour', () => {
    expect(COPY.en.close.title.replace(/\s+/g, ' ')).toMatch(/after 7:00/); expect(COPY.zh.close.title).toContain('7点多')
    expect(SKY.en.nextAt).toMatch(/^After /); expect(SKY.zh.nextAt).toContain('7点多')
  })
  it('the answer to a sign-up is at most three sentences and asks nothing', () => {
    for (const s of [COPY.en.form.okBody, COPY.zh.form.okBody]) { expect(s).not.toMatch(/[?？]/); expect(s.match(/[.。]/g)!.length).toBeLessThanOrEqual(3) }
  })
})

describe('中文 on a page that has none', () => {
  const there = (el: Parameters<typeof render>[0]) => { render(el); const to = screen.getByRole('link', { name: '中文' }).getAttribute('href'); cleanup(); return to }
  it('goes to the closest page there is, and the archive says why', () => {
    expect(there(<Header lang="en" here="about" />)).toBe('/zh#who-h'); expect(there(<Header lang="en" here="archive" twin="/zh/issues" />)).toBe('/zh/issues'); expect(there(<Header lang="en" front />)).toBe('/zh')
    expect(there(<Header lang="en" />)).toBe('/zh/issues#english'); expect(/id="who-h"/.test(readFileSync('components/site/Who.tsx', 'utf8'))).toBe(true)
    expect(readFileSync('components/site/pages.tsx', 'utf8')).toMatch(/id="english" className="page-p only-en"/); expect(css).toMatch(/\.only-en:not\(:target\) \{ display: none/)
  })
  it('the archive opens on its issues, with no line of its own', () => { expect(COPY.en.archive).not.toHaveProperty('body'); expect(COPY.en.archive.onlyEn).toBe(''); expect(typeof ArchivePage).toBe('function') })
})

describe('the search', () => {
  const hits = (q: string, text: string) => matcher(choose(q, hit => hit(fold(text))))(fold(text))
  it('knows a company by its ticker and by its Chinese name', () => {
    for (const [q, text] of [['nvda', 'Nvidia stops selling'], ['tsla', 'Tesla cut prices'], ['goog', 'Google said'], ['msft', 'Microsoft said'], ['amzn', 'Amazon said'], ['aapl', 'Apple said'], ['tsm', 'TSMC makes them'], ['微软', 'Microsoft said']]) expect([q, hits(q, text)]).toEqual([q, true])
  })
  it('takes a Chinese word on the English side', () => {
    for (const [q, text] of [['央行', 'The Bank of Canada held'], ['央行', 'The Federal Reserve hiked'], ['中国', 'China bought'], ['芯片', 'fewer chips'], ['关税', 'a tariff on steel'], ['房价', 'home prices fell'], ['失业', 'unemployment rose']]) expect([q, hits(q, text)]).toEqual([q, true])
    expect(hits('芯片', 'The Bank of Canada held')).toBe(false); expect(matcher(asked('tsm'))(fold('gtsma'))).toBe(false)
  })
  it('has a row past the eighth that the arrows reach and Enter opens', async () => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true }
    vi.stubGlobal('fetch', async () => Response.json({ issues: Array.from({ length: 11 }, (_, n) => ({ title: `Rates ${n}`, href: `/issues/r${n}`, date: `2026-12-${10 + n}`, figure: null, heads: '', text: '' })), words: [] }))
    const user = userEvent.setup(); render(<Header lang="en" twin="/zh" />); Element.prototype.scrollIntoView = () => {}
    await user.click(screen.getByRole('link', { name: COPY.en.find.button })); await user.type(screen.getByRole('combobox', { hidden: true }), 'rates')
    const last = await waitFor(() => screen.getByRole<HTMLAnchorElement>('option', { name: 'See all 11 issues', hidden: true })), opened = vi.fn((e: Event) => e.preventDefault()); last.addEventListener('click', opened)
    expect(last.getAttribute('href')).toBe('/issues?q=rates'); expect(screen.getAllByRole('option', { hidden: true })).toHaveLength(9); expect(document.querySelector('.find-list p')?.textContent).toBe('11 issues')
    await user.keyboard('{ArrowUp}'); expect(last.getAttribute('aria-selected')).toBe('true'); await user.keyboard('{Enter}'); expect(opened).toHaveBeenCalledOnce()
  })
  it('keeps GPT-4-level in one piece', () => { expect(unbroken('GPT-4-level')).toBe('GPT-\u20604-\u2060level'); expect(unbroken('a low-cost run - 4')).toBe('a low-cost run - 4') })
  it('holds it in an issue with a span, so what is copied is what was written', () => {
    expect(held('<p>GPT-3.5-level, <a href="https://x.ca/2026-12-16-a">10-year</a> and low-cost</p>')).toBe('<p>GP<span class="word">T-3.5-l</span>evel, <a href="https://x.ca/2026-12-16-a">1<span class="word">0-y</span>ear</a> and low-cost</p>')
  })
})

describe('the layout holds', () => {
  it('a note from the buttons on an issue lies outside their row', () => { expect(css).toMatch(/\.acts-say \{[^}]*position: absolute/); expect(css).toMatch(/\.acts \.btn \{[^}]*white-space: nowrap/) })
  it('the dawn picture has flat ground under it while it loads', () => { expect(css).toMatch(/--ground: linear-gradient\(var\(--night\)/) })
  it('a heading is never the last thing on a printed page, nor is a block that holds only a heading', () => { expect(css).toMatch(/@media print \{ h2, h3, \.block:has\(> h2:last-child, > h3:last-child\) \{ break-after: avoid/) })
  it('the button after a sign-up without scripts stands clear of the words', () => { expect(css).toMatch(/\.page--join \.page-p \+ p:has\(\.btn\) \{ margin-top: 24px/) })
  it('type grows on a very wide screen', () => { expect(css).toMatch(/@media \(min-width: 2100px\) \{ html \{ font-size: 125%/) })
})
