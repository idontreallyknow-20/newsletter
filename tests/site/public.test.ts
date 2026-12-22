import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { COPY } from '@/lib/copy'
import { asked, excerpt, fold, instead, matcher, pieces, search, type Index } from '@/lib/find'
import { printed } from '@/lib/printed'
import * as w from '../email/harness'

vi.mock('@/lib/db', async () => ({ db: (await import('../email/harness')).db }))
w.useEmailWorld()

const date = (d: string) => d
const index: Index = {
  issues: [
    { title: 'Inflation fell to 2.4%', href: '/issues/a', date: '2026-12-15', figure: '2.4%', heads: 'What moved', text: 'He said rates would hold. If you have a variable-rate mortgage, that’s good news. Commerce Secretary Howard Lutnick spoke.' },
    { title: 'Mortgages after the hike', href: '/issues/b', date: '2026-12-10', figure: null, heads: '', text: 'The core inflation rate matters here.' },
    { title: '央行加息', href: '/zh/issues/c', date: '2026-12-10', figure: null, heads: '', text: '今天加息。如果你背着浮动利率房贷，月供又要涨了。' },
  ],
  words: [{ term: 'core inflation', meaning: 'prices without food and energy', href: '/issues/b' }, { term: 'dot plot', meaning: 'a chart nobody else mentions', href: '/issues/a' }],
}

describe('search reads the whole issue', () => {
  const titles = (q: string) => search(index, q, 'en', date).issues.map(i => i.title)
  it('finds a word that is only in the text, and puts headlines first', () => {
    expect(titles('Lutnick')).toEqual(['Inflation fell to 2.4%'])
    expect(titles('mortgages')).toEqual(['Mortgages after the hike', 'Inflation fell to 2.4%'])
    expect(titles('房贷')).toEqual(['央行加息'])
  })
  it('shows the sentence that matched', () => {
    expect(search(index, 'mortgage', 'en', date).issues[1].line).toBe('If you have a variable-rate mortgage, that’s good news.')
    expect(excerpt(`${'x '.repeat(200)}needle ${'y '.repeat(200)}`, ['needle'], 'en')).toMatch(/^….*needle.*…$/)
    expect(pieces('Two mortgages here', ['mortgage'])).toEqual(['Two ', 'mortgages', ' here'])
  })
  it('a short word does not match inside a longer one', () => { expect(matcher(asked('AI'))(fold('He said so'))).toBe(false); expect(matcher(asked('AI'))(fold('经济和AI'))).toBe(true) })
  it('takes anything typed without breaking', () => { for (const q of ['(', '[a-', '\\', '.*', '$600', '   ', 'a'.repeat(5000), '\u0000', '🙂']) expect(() => { search(index, q, 'en', date); pieces('text (', asked(q)) }).not.toThrow(); expect(titles('.*')).toEqual([]) })
  it('a search with no result offers words that have one', () => { for (const t of instead(index)) expect(search(index, t, 'en', date).issues.length).toBeGreaterThan(0); expect(instead(index)).toEqual(['core inflation']) })
  it('each language gets its own file, with the full text in it', async () => {
    await w.sql('INSERT INTO sent_emails (subject, body_markdown, slug, issue_date, status, subject_zh, body_markdown_zh) VALUES ($1,$2,$3,$4,$5,$6,$7)', ['Rates', 'Intro.\n\n## Part\n\nThe **Lutnick** line.', 'rates', '2026-12-17', 'sent', '利率', '开头。\n\n## 部分\n\n房贷要涨。'])
    const en = await (await (await import('@/app/search.json/route')).GET()).json() as Index, zh = await (await (await import('@/app/(zh)/zh/search.json/route')).GET()).json() as Index
    expect(en.issues.find(i => i.href === '/issues/rates')?.text).toBe('Intro. The Lutnick line.')
    expect(zh.issues.find(i => i.href === '/zh/issues/rates')?.text).toBe('开头。房贷要涨。')
    expect(JSON.stringify(en)).not.toContain('房贷')
  })
})

describe('the sign-up form fits a phone', () => {
  const css = readFileSync('app/site.css', 'utf8')
  // Both were cut off or squeezed to nothing: a grid column grows to its content unless told not to.
  it('the closing form cannot be wider than the page', () => expect(css).toMatch(/\.close \{[^}]*grid-template-columns: minmax\(0, 1fr\)/))
  it('the button drops under the box when there is no room to type', () => { expect(css).toMatch(/\.join-row \{[^}]*flex-wrap: wrap/); expect(css).toMatch(/\.join-row input \{ flex: 1000 1 11rem/) })
  it('forced colours are set after the switch rules they must beat', () => { const kit = readFileSync('app/kit.css', 'utf8'); expect(kit.indexOf('forced-colors')).toBeGreaterThan(kit.lastIndexOf('.k-switch:active')) })
})

describe('what the public pages claim', () => {
  const said = (lang: 'en' | 'zh') => JSON.stringify(COPY[lang], (_k, v) => typeof v === 'function' ? String(v) : v)
  it('no page promises that every source is named, or that Joseph read a draft', () => {
    for (const s of [said('en'), said('zh'), readFileSync('app/(en)/about/page.tsx', 'utf8'), readFileSync('lib/seo.ts', 'utf8')]) expect(s).not.toMatch(/every source|every fact|One click to leave|previewed to|approved|每个来源|每个事实|过目|一键退订/)
  })
  it('the answer to a sign-up is true for every address', () => { expect(COPY.en.form.okTitle + COPY.en.form.okBody).not.toMatch(/You’re on the list\./); expect(COPY.zh.form.okTitle + COPY.zh.form.okBody).not.toMatch(/订阅成功/) })
  it('Chinese has one spacing rule and one Nvidia', () => {
    expect(said('zh')).not.toMatch(/[\u4e00-\u9fff] [0-9]|[0-9] [\u4e00-\u9fff]/)
    expect(printed('Nvidia 的 AI 芯片卖了 35 亿')).toBe('英伟达的AI芯片卖了35亿')
    expect(printed('见 [报道](https://x.test/Nvidia-chips)')).toContain('https://x.test/Nvidia-chips')
    expect(printed('Nvidia sells chips')).toBe('Nvidia sells chips')
  })
  it('a Chinese reader page has a Chinese title', async () => {
    for (const [load, title] of [[() => import('@/app/(en)/preferences/page'), '订阅设置'], [() => import('@/app/(en)/unsubscribe/page'), '退订']] as const) {
      const { generateMetadata } = await load()
      expect((await generateMetadata({ searchParams: Promise.resolve({ lang: 'zh' }) })).title).toBe(title)
    }
  })
})
