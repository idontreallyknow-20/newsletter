import { issueNumber } from '@/lib/frontpage'
import { readFileSync, statSync } from 'node:fs'
import type { Metadata } from 'next'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { prerender } from 'react-dom/static'
import { describe, expect, it, vi } from 'vitest'
import Privacy from '@/components/site/Privacy'
import { ARTICLES, getArticle } from '@/lib/articles'
import { COPY, dateText } from '@/lib/copy'
import { asked, choose, excerpt, fold, instead, matcher, pieces, search, type Index } from '@/lib/find'
import { printed } from '@/lib/printed'
import { minutes } from '@/lib/reading'
import { articleJsonLd, personJsonLd } from '@/lib/seo'
import * as w from '../email/harness'

vi.mock('@/lib/db', async () => ({ db: (await import('../email/harness')).db }))
vi.mock('next/font/local', () => ({ default: () => ({ variable: '' }) }))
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
  it('finds a word in any of its forms', () => {
    const has = (q: string, text: string) => matcher(asked(q))(fold(text))
    expect(has('taxes', 'a tax on homes')).toBe(true); expect(has('companies', 'one company')).toBe(true); expect(has('prices', 'the price')).toBe(true); expect(has('losses', 'a loss')).toBe(true)
    expect(has('interest-rate', 'the interest rate')).toBe(true); expect(has('interest rates', 'an interest-rate cut')).toBe(true); expect(has('e-mail', 'an email')).toBe(true)
    expect(has('A.I.', 'an AI model')).toBe(true); expect(has('US', 'the U.S. economy')).toBe(true); expect(has('U.S.', 'US jobs')).toBe(true)
    expect(has('“mortgage”?', 'a mortgage')).toBe(true); expect(has('$600', 'about $600 billion')).toBe(true)
    expect(has('series', 'a serious service')).toBe(false); expect(has('series', 'a series of cuts')).toBe(true); expect(has('news', 'a new rule')).toBe(false)
    expect(pieces('An interest rate and taxes', asked('interest-rate tax')).filter((_, i) => i % 2)).toEqual(['interest rate', 'taxes'])
  })
  it('Chinese typed as one phrase is looked up word by word when the phrase is nowhere', () => {
    expect(titles('房贷利率')).toEqual(['央行加息']); expect(titles('央行的月供')).toEqual(['央行加息']); expect(titles('央行加息')).toEqual(['央行加息'])
    expect(search(index, '房贷利率', 'zh', date).issues[0].line).toContain('浮动利率房贷'); expect(titles('火星移民')).toEqual([])
    expect(choose('inf', hit => hit('inflation fell'))).toEqual(['inf*']); expect(choose('ai', hit => hit('ai and air'))).toEqual(['ai']); expect(matcher(['inf*'])('inflation fell')).toBe(true)
    expect(choose('央行加息', hit => hit('央行加息了'))).toEqual(['央行加息']); expect(choose('央行加息', hit => hit('加息的是央行'))).toEqual(['央行', '加息'])
  })
  it('a name is found whichever way it is typed, and the word that is printed is marked', () => {
    const issue = (title: string, text: string) => ({ title, href: `/${title}`, date: '2026-12-09', figure: null, heads: '', text })
    const zh = { issues: [issue('英伟达停售获准对华销售的AI芯片', '英伟达已经告诉客户。'), issue('通胀降到2.4%', '加拿大央行行长麦克勒姆说通胀会回落。')], words: [] }, en = { issues: [issue('Rates hold', 'Tiff Macklem said the Bank of Canada would wait.'), issue('Chips', 'Nvidia told its customers.')], words: [] }
    const found = (i: Index, q: string, lang: 'en' | 'zh') => { const s = search(i, q, lang, date); return s.issues.map(x => [x.title.slice(0, 5), ...pieces(`${x.title} ${x.line ?? ''}`, choose(q, hit => i.issues.some(y => hit(fold(`${y.title} ${y.text}`))))).filter((_, k) => k % 2)]) }
    for (const q of ['Nvidia', '英伟达']) expect(found(zh, q, 'zh')[0].slice(0, 2)).toEqual(['英伟达停售', '英伟达'])
    expect(found(zh, 'Nvidia芯片', 'zh')).toHaveLength(1); expect(found(zh, '通货膨胀', 'zh')[0].slice(0, 2)).toEqual(['通胀降到2', '通胀'])
    for (const q of ['麦克勒姆', 'Macklem', 'BoC', 'Bank of Canada']) expect([q, found(zh, q, 'zh').map(x => x[0])]).toEqual([q, ['通胀降到2']])
    for (const q of ['BoC', 'bank of canada', '加拿大央行']) expect([q, found(en, q, 'en')]).toEqual([q, [['Rates', 'Bank of Canada']]])
    for (const q of ['麦克勒姆', 'macklem']) expect([q, found(en, q, 'en')]).toEqual([q, [['Rates', 'Macklem']]])
  })
  it('a word of two characters is never looked up as two loose ones', () => {
    const loose = { issues: [{ title: '房租和物价', href: '/zh/issues/d', date: '2026-12-09', figure: null, heads: '', text: '房租没动，物价上涨。' }], words: [] }, found = (q: string) => search(loose, q, 'zh', date).issues.length
    expect([found('房价'), found('房价上涨'), found('物价'), found('物价房租')]).toEqual([0, 0, 1, 1]); expect(choose('月供涨吗', () => false)).toEqual(['月供涨吗'])
  })
  it('a month and a day are one date, in either language and any order', () => {
    const days = { issues: ['2026-12-09', '2026-12-19', '2026-12-10', '2026-11-09'].map(d => ({ title: d === '2026-12-10' ? 'The day after December 9' : 'December, and 9 more', href: d, date: d, figure: null, heads: '', text: '' })), words: [] }
    for (const lang of ['en', 'zh'] as const) for (const q of ['December 9', 'Dec 9', 'dec. 9th', '9 December', '9th of Dec', 'December 9, 2026', '12月9日', '12月9号', '2026年12月9日', '１２月９日']) expect([q, search(days, q, lang, d => dateText(d, lang)).issues.map(i => i.date).sort()]).toEqual([q, ['2026-12-09', '2026-12-10']])
    expect(['december 2.4%', 'december 24,000', 'dec 45', 'march 2026', '$25 march'].flatMap(q => asked(q)).join(' ')).toBe('december 2.4% december 24,000 dec 45 march 2026 $25 march')
    expect(pieces('Out on Dec. 9 and 12月9日, not Dec. 19', asked('december 9')).filter((_, i) => i % 2)).toEqual(['Dec. 9', '12月9日']); expect(search(days, 'December 30', 'en', date).issues).toEqual([])
  })
  it('a month is found short or long, in either language, whatever the page prints', () => {
    const year = { issues: Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}-12`).map(d => ({ title: 'Rates', href: d, date: d, figure: null, heads: '', text: 'It may march on, and decide.' })), words: [] }
    const [long, short, han] = ['January February March April May June July August September October November December', 'jan feb mar apr may jun jul aug sept oct nov dec', '一 二 三 四 五 六 七 八 九 十 十一 十二'].map(x => x.split(' '))
    for (const lang of ['en', 'zh'] as const) for (let i = 0; i < 12; i++) for (const q of [long[i], short[i], `${han[i]}月`, `${i + 1}月`, `${i + 1}月份`, `2026年${i + 1}月`, `${short[i]} 2026`]) expect([lang, q, search(year, q, lang, d => dateText(d, lang)).issues[0]?.date]).toEqual([lang, q, `2026-${String(i + 1).padStart(2, '0')}-12`])
    for (const q of ['dec', 'December', '十二月', '12月']) expect([q, search(year, q, 'en', date).issues.length]).toEqual([q, 1])
    expect(search(year, '一月', 'zh', date).issues.map(i => i.date)).toEqual(['2026-01-12'])
  })
  it('a date in figures is month first, and a fraction or a slogan is left alone', () => {
    const on = (text: string, iso = '2026-12-09') => ({ issues: [{ title: 'A', href: '/a', date: iso, figure: null, heads: '', text }], words: [] }), n = (q: string, i: Index) => search(i, q, 'en', date).issues.length
    for (const q of ['12/9', '12/09', '12/9/2026', '2026/12/9']) expect([q, n(q, on('')), n(q, on('', '2026-12-19')), n(q, on('', '2026-09-12'))]).toEqual([q, 1, 0, 0])
    expect(asked('24/7 50/50 1.5/2')).toEqual(['24/7', '50/50', '1.5/2']); expect(n('9/11', on('After 9/11 it closed.'))).toBe(1)
  })
  it('a name is found by its other spelling', () => {
    const has = (q: string, text: string) => matcher(asked(q))(fold(text)), marks = (q: string, text: string) => pieces(text, asked(q)).filter((_, i) => i % 2)
    for (const q of ['data center', 'data centers', 'data centre', 'data-centres', '数据中心']) for (const t of ['Nvidia’s data centre revenue', 'new data centers', '数据中心业务']) expect([q, t, has(q, t)]).toEqual([q, t, true])
    for (const q of ['chatgpt', 'ChatGPT', 'chat gpt', 'gpt4', 'GPT-4', 'gpt']) expect([q, has(q, 'When GPT-4’s API launched')]).toEqual([q, true])
    expect(marks('chatgpt', 'GPT-6.2 and ChatGPT')).toEqual(['GPT', 'ChatGPT']); expect(marks('gpt4', 'GPT-4-class')).toEqual(['GPT-4'])
    expect([has('labor', 'the labour market'), has('labour', 'a labor board'), has('h200', 'the H200 chip'), has('gpt4', 'GPT-6.2')]).toEqual([true, true, true, false])
  })
  it('a number is one word, commas and points included, and never the tail of another', () => {
    const has = (q: string, text: string) => matcher(asked(q))(fold(text)), marks = (q: string, text: string) => pieces(text, asked(q)).filter((_, i) => i % 2)
    expect(asked('6,000 jobs, rates')).toEqual(['6,000', 'jobs', 'rates'])
    for (const t of ['rose 4.6% to 24,000', '$600,000', '16,000 jobs', '6,000,000 people', 'the RTX Pro 6000D', '每年大约花 6000 亿美元']) expect([t, has('6,000', t)]).toEqual([t, false])
    for (const t of ['lost 6,000 jobs', 'about $6,000.', 'US$6,000', '减少了6,000个', '减少6000个']) expect([t, has('6,000', t)]).toEqual([t, true])
    for (const t of ['0.25%', '2.25%', '125%']) expect([t, has('25%', t)]).toEqual([t, false])
    for (const t of ['a 25% tariff', '20-25%', '涨了25%']) expect([t, has('25%', t)]).toEqual([t, true])
    expect(marks('6,000', 'The US lost 6,000 jobs and 4.6% of 24,000')).toEqual(['6,000']); expect(marks('25%', 'From 0.25% to 25%')).toEqual(['25%'])
    expect(has('6000', '6,000 jobs')).toBe(true); expect(has('6000亿', '6000 亿美元')).toBe(true); expect(has('6,0', '6,000 jobs')).toBe(true); expect(has('$24,000', '$24,000 more')).toBe(true); expect(has('$600', 'about $600 billion')).toBe(true); expect(has('2.4%', 'fell to 2.4%')).toBe(true); expect(has('2024,2025', 'in 2025 and 2024')).toBe(true)
  })
  it('a Chinese figure is found by either way of writing it', () => {
    const has = (q: string, text: string) => matcher(asked(q))(fold(text))
    for (const q of ['24,000', '24000', '2.4万', '２４，０００']) for (const t of ['新增2.4万个岗位', '新增2.4 万个岗位', '新增24,000个岗位']) expect([q, t, has(q, t)]).toEqual([q, t, true])
    for (const t of ['新增12.4万个', '新增2.4亿', '新增0.24万', '新增124,000个']) expect([t, has('24,000', t), has('2.4万', t)]).toEqual([t, false, false])
    expect(has('6000亿', '600,000,000,000')).toBe(true)
  })
  it('a word of three letters or fewer matches whole words only', () => {
    const marks = (q: string, text: string) => pieces(text, asked(q)).filter((_, i) => i % 2)
    expect(marks('AI', 'Air Canada paid for AI and three AIs, aid aside. AI和经济')).toEqual(['AI', 'AIs', 'AI'])
    expect(marks('US', 'The US used US$35 in the U.S. economy, as usual. It uses more')).toEqual(['US', 'US', 'U.S'])
    expect(marks('Fed', 'The Fed and federal banks')).toEqual(['Fed']); expect(marks('tax', 'taxes and taxi')).toEqual(['taxes'])
    expect(marks('hike', 'It hiked')).toEqual(['hiked']); expect(titles('ha')).toHaveLength(1) // nothing says "ha", so it is the start of "hard"
  })
  it('the archive says so when the full text is missing', () => { expect(readFileSync('components/site/Archive.tsx', 'utf8')).toMatch(/catch\(\(\) => setShort\(true\)\)/) })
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
  it('the confirmation is never laid out in the form’s two columns, and the note has 8rem or a row to itself', () => { expect(css).not.toMatch(/\.sun-form \.join (?:\{|>)/); expect(css).toMatch(/\.sun-form \.join:not\(\.join--done\) \{[^}]*flex-wrap: wrap/); expect(css).toMatch(/\.sun-form [^{]*\.join-note \{ flex: 1 1 8rem/) })
  it('forced colours are set after the switch rules they must beat', () => { const kit = readFileSync('app/kit.css', 'utf8'); expect(kit.indexOf('forced-colors')).toBeGreaterThan(kit.lastIndexOf('.k-switch:active')) })
})

describe('without a script', () => {
  const css = readFileSync('app/site.css', 'utf8')
  it('nothing is shown that needs one', () => {
    expect(css).toMatch(/@media \(scripting: none\) \{ \.js \{ display: none !important; \}/)
    for (const [file, what] of [['Archive', 'arch-tools js'], ['Archive', 'arch-clock js'], ['Actions', 'acts js'], ['Editions', 'js']]) expect(readFileSync(`components/site/${file}.tsx`, 'utf8')).toContain(`className="${what}"`)
  })
})

describe('what the public pages claim', () => {
  const said = (lang: 'en' | 'zh') => JSON.stringify(COPY[lang], (_k, v) => typeof v === 'function' ? String(v) : v)
  it('no page promises that every source is named, or that Joseph read a draft', () => {
    for (const s of [said('en'), said('zh'), readFileSync('app/(en)/about/page.tsx', 'utf8'), readFileSync('lib/seo.ts', 'utf8')]) expect(s).not.toMatch(/every source|every fact|One click to leave|previewed to|approved|每个来源|每个事实|过目|一键退订/)
  })
  it('one time promise, in the site, the emails and the metadata', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const { welcomeEmail } = await import('@/lib/mails'), { siteMetadata } = await import('@/components/site/Page')
    const mails = (['en', 'zh'] as const).flatMap(language => (['daily', 'weekly'] as const).map(frequency => welcomeEmail({}, { email: 'a@example.com', language, frequency }).text))
    for (const s of [said('en'), said('zh'), ...mails, JSON.stringify([siteMetadata('en'), siteMetadata('zh')]), readFileSync('lib/email-template.ts', 'utf8')]) expect(s).not.toMatch(/(?:around|about) 7(?::00)? ?AM|by 7(?::00)? AM|7点(?:左右|前[，讲])/)
    expect([mails[0], mails[1]].every(m => m.includes('between 7:00 and 8:00 AM Toronto time'))).toBe(true); expect([mails[2], mails[3]].every(m => /多伦多时间.*早上7点到8点之间发出/.test(m))).toBe(true)
  })
  it('counts read as English and Chinese', () => {
    const en = COPY.en.run.body, zh = COPY.zh.run.body
    expect([en(10, 'December 6'), en(1, 'December 6')]).toEqual(['10 daily issues since December 6.', '1 daily issue since December 6.'])
    expect(zh(10, '12月6日')).toBe('12月6日以来出了10期日报。')
  })
  it('a caption written by hand stands only while the issue prints its figure', () => {
    const slug = 'nvidia-stops-selling-china-chips-it-s-allowed-to-sell', issue = (body: string) => ({ slug, date: '2026-12-17', subject: 'Nvidia stops', body }) as never
    expect(issueNumber(issue('Nvidia’s share of China’s market had fallen to 34% by June.'))).toMatchObject({ figure: '34%', label: 'Nvidia’s share of China’s data centre AI chips' })
    expect(issueNumber(issue('Nvidia’s share of China’s market had fallen to 12% by June.'))?.figure).toBe('12%')
  })
  it('a summary does not say more than its chart', () => {
    const a = getArticle('canada-productivity-problem-and-ai')!, [us, ca] = a.figure.data.map(d => d.value).sort((x, y) => y - x)
    expect([ca, us]).toEqual([26.7, 67.9]); expect(a.summary).toContain('well under half as fast'); expect(a.summary).not.toMatch(/a quarter as fast/)
  })
  it('a year is named, not called this one', () => { expect(said('zh')).not.toMatch(/今年/); expect(COPY.zh.long.body).toContain('2026年') })
  it('an explainer takes as long as its words do, and nobody types the time', async () => {
    expect(readFileSync('lib/articles.ts', 'utf8')).not.toMatch(/readTime|min read/)
    const { Long } = await import('@/components/site/IssuePage')
    for (const a of ARTICLES) expect((await new Response((await prerender(createElement(Long, { article: a, cover: undefined, older: null, newer: null }))).prelude).text()).replaceAll('<!-- -->', '')).toContain(`${COPY.en.issue.long}${COPY.en.issue.comma}${COPY.en.issue.minutes(minutes([a.intro, ...a.sections.map(s => `${s.heading ?? ''} ${s.body}`)].join(' ')))}`)
  })
  it('names no editor for an issue AI drafted', () => {
    const ld = (ai: boolean) => articleJsonLd({ path: '/issues/a', title: 'A', description: 'B', datePublished: '2026-12-17', section: 'C', lang: 'en', image: '/a.png', ai })
    expect(ld(true)).not.toHaveProperty('editor'); expect(ld(true).author['@type']).toBe('Organization'); expect(ld(false).author['@type']).toBe('Person')
  })
  it('the answer to a sign-up is true for every address', () => { expect(COPY.en.form.okTitle + COPY.en.form.okBody).not.toMatch(/You’re on the list\./); expect(COPY.zh.form.okTitle + COPY.zh.form.okBody).not.toMatch(/订阅成功/) })
  it('the privacy page counts the companies that handle an address, and says what an erased reader leaves', () => {
    const page = (lang: 'en' | 'zh') => renderToStaticMarkup(createElement(Privacy, { lang })), en = page('en'), zh = page('zh')
    expect(en).not.toMatch(/show it to anyone/); expect(zh).not.toContain('不给别人看')
    expect(en).toContain('We don’t sell it. Only the three companies that run the newsletter for us handle it.'); expect(zh).toContain('不出售，只有替我们运营通讯的三家公司会经手。')
    for (const html of [en, zh]) expect(html.match(/<li><strong>/g)).toHaveLength(3)
    expect(en).toContain('One unreadable mark stays, so that an old list can’t bring you back.'); expect(zh).toMatch(/只留下一个无法还原成邮箱的记号，这样旧名单就不会把你加回来/)
  })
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
  it('nothing calls Joseph the writer of issues AI drafted', () => { expect(JSON.stringify(personJsonLd())).toContain('is the founder of Daily Brief'); expect(readFileSync('lib/seo.ts', 'utf8')).not.toMatch(/founder and writer/) })
  it('every page is shared under its own name', async () => {
    const pages = { '/issues': () => import('@/app/(en)/issues/page'), '/words': () => import('@/app/(en)/words/page'), '/subscribe': () => import('@/app/(en)/subscribe/page'), '/privacy': () => import('@/app/(en)/privacy/page'), '/zh/issues': () => import('@/app/(zh)/zh/issues/page'), '/zh/words': () => import('@/app/(zh)/zh/words/page'), '/zh/subscribe': () => import('@/app/(zh)/zh/subscribe/page'), '/zh/privacy': () => import('@/app/(zh)/zh/privacy/page') }
    for (const [url, load] of Object.entries(pages)) {
      const { metadata: m } = await load() as { metadata: Metadata }
      expect(m.openGraph).toMatchObject({ title: m.title, description: m.description, url, siteName: 'Daily Brief', locale: url.startsWith('/zh') ? 'zh_CN' : 'en_CA', images: [{ url: url.startsWith('/zh') ? '/share/zh/daily-brief.png' : '/share/daily-brief.png' }] })
    }
  })
  it('the front page and every issue say their own address, and a share picture’s words are the ones on it', async () => {
    await w.sql('INSERT INTO sent_emails (subject, body_markdown, slug, issue_date, status, subject_zh, body_markdown_zh) VALUES ($1,$2,$3,$4,$5,$6,$7)', ['Rates', w.BODY, 'rates', '2026-12-17', 'sent', '利率', w.BODY_ZH])
    const url = async (m: Metadata | Promise<Metadata>) => (await m).openGraph?.url, of = (slug: string) => ({ params: Promise.resolve({ slug }) })
    const en = await import('@/app/(en)/issues/[slug]/page'), zh = await import('@/app/(zh)/zh/issues/[slug]/page')
    expect(await Promise.all([url((await import('@/app/(en)/page')).metadata), url((await import('@/app/(zh)/zh/page')).metadata), url(en.generateMetadata(of('rates'))), url(en.generateMetadata(of(ARTICLES[0].slug))), url(zh.generateMetadata(of('rates')))])).toEqual(['/', '/zh', '/issues/rates', `/issues/${ARTICLES[0].slug}`, '/zh/issues/rates'])
    expect(JSON.stringify((await import('@/app/(en)/page')).metadata.openGraph)).toContain('/share/daily-brief.png'); expect(JSON.stringify((await import('@/app/(en)/about/page')).metadata.openGraph)).toContain('explained at 7 AM')
  })
})

describe('the pages a signed link opens', () => {
  const show = async (path: 'preferences' | 'unsubscribe' | 'confirm' | 'unsubscribed', q: Record<string, string>) => {
    const { default: Page } = await ({ preferences: () => import('@/app/(en)/preferences/page'), unsubscribe: () => import('@/app/(en)/unsubscribe/page'), confirm: () => import('@/app/(en)/confirm/page'), unsubscribed: () => import('@/app/(en)/unsubscribed/page') })[path]() as { default: (p: { searchParams: Promise<Record<string, string>> }) => Promise<ReactNode> }
    const html = renderToStaticMarkup(await Page({ searchParams: Promise.resolve(q) }))
    return { html, h1: /<h1>(.*?)<\/h1>/.exec(html)![1], twin: new URL(/<a href="([^"]*)" hrefLang="(?:zh-CN|en-CA)"/.exec(html)![1].replace(/&amp;/g, '&'), 'https://x.test') }
  }
  it('say which language they are in, from the first link to the last', async () => {
    const { html } = await show('preferences', { lang: 'zh' })
    expect(html).toMatch(/^<a class="jump" href="#main" lang="zh-CN">/); expect(html).toContain(COPY.zh.skip); expect(html).not.toContain(COPY.en.skip)
    for (const tag of ['header', 'main', 'footer']) expect(html).toMatch(new RegExp(`<${tag}[^>]* lang="zh-CN"`))
  })
  it('switch language in place and keep the reader’s link, both ways', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const { signReader, signReaderGrant } = await import('@/lib/secret')
    await w.addReader('li+news@example.com', { language: 'zh' })
    const link = { email: 'li+news@example.com', token: signReader('li+news@example.com') }, t = signReaderGrant({ email: 'new+news@example.com', language: 'zh', frequency: 'daily', purpose: 'confirm', exp: Date.now() + 1e6 })
    for (const [path, q, zh, en] of [['preferences', { ...link, freq: 'weekly' }, '订阅设置', 'Email preferences'], ['unsubscribe', link, '要退订吗？', 'Leave the list?'], ['confirm', { t }, '请确认你的邮箱', 'Confirm your address'], ['unsubscribed', { t, lang: 'zh' }, '你已退订。', 'You’re off the list.']] as const) {
      const a = await show(path, q), b = await show(path, Object.fromEntries(a.twin.searchParams)), c = await show(path, Object.fromEntries(b.twin.searchParams))
      expect([path, a.h1, b.h1, c.h1]).toEqual([path, zh, en, zh])
      expect(a.twin.pathname).toBe(`/${path}`); expect(Object.fromEntries(b.twin.searchParams)).toMatchObject(q)
    }
  })
  it('the light in the window is on until the reader has left', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const { signReader, signReaderGrant } = await import('@/lib/secret'), link = (email: string) => ({ email, token: signReader(email) })
    await w.addReader('here@example.com'); await w.addReader('gone@example.com', { status: 'unsubscribed' })
    const cut = async (path: 'preferences' | 'unsubscribe' | 'unsubscribed', q: Record<string, string>) => /<img class="cut" src="([^"]*)" alt="" width="240" height="160"/.exec((await show(path, q)).html)?.[1]
    expect(await cut('unsubscribe', link('here@example.com'))).toBe('/sky/sill.svg'); expect(await cut('unsubscribe', link('gone@example.com'))).toBe('/sky/sill-out.svg'); expect(await cut('unsubscribe', {})).toBe('/sky/sill.svg')
    expect(await cut('unsubscribed', { t: signReaderGrant({ email: 'gone@example.com', language: 'en', frequency: 'daily', purpose: 'undo', exp: Date.now() + 1e6 }) })).toBe('/sky/sill-out.svg'); expect(await cut('unsubscribed', {})).toBe('/sky/sill.svg')
    expect(await cut('preferences', link('here@example.com'))).toBe('/sky/box.svg')
    for (const f of ['door', 'box', 'sill', 'sill-out']) expect(statSync(`public/sky/${f}.svg`).size).toBeLessThan(20_000)
  })
  it('nobody who gets one a week is offered one a week', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const { signReader } = await import('@/lib/secret'), page = async (email: string, page?: string) => (await show('unsubscribe', { email, token: signReader(email), ...(page && { page }) })).html
    await w.addReader('daily@example.com'); await w.addReader('weekly@example.com', { frequency: 'weekly' })
    expect(await page('daily@example.com')).toContain('Switch to one a week'); expect(await page('daily@example.com', 'zh')).toContain('改成每周一期')
    for (const p of [undefined, 'zh']) expect(await page('weekly@example.com', p)).not.toMatch(/one a week|每周一期|freq=weekly/)
  })
  it('open at once, so an early press is not lost to the page turning', async () => { for (const p of ['preferences', 'unsubscribe', 'confirm', 'unsubscribed'] as const) expect((await show(p, {})).html).toContain('@view-transition{navigation:none}') })
  it('claim only what a signed link proves', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const { signReaderGrant } = await import('@/lib/secret'), t = (purpose: 'confirm' | 'undo', ms: number) => signReaderGrant({ email: 'li@example.com', language: 'en', frequency: 'daily', purpose, exp: Date.now() + ms })
    const h1 = async (path: 'confirm' | 'unsubscribed', q: Record<string, string>) => [(await show(path, q)).h1, (await show(path, { ...q, page: 'zh' })).h1]
    for (const q of [{ done: 'no' }, { done: '1' }, { done: 'back', t: 'x.y' }, {}]) expect(await h1('confirm', q as Record<string, string>)).toEqual(['That link is not complete.', '这个链接不完整。'])
    for (const q of [{}, { t: 'x.y' }]) expect(await h1('unsubscribed', q as Record<string, string>)).toEqual(['Want to leave the list?', '想退订吗？'])
    expect(await h1('confirm', { done: '1', t: t('confirm', 1e6) })).toEqual(['You’re on the list.', '订阅成功。']); expect(await h1('confirm', { done: 'back', t: t('undo', -1) })).toEqual(['You’re back on the list.', '欢迎回来。'])
    expect(await h1('confirm', { t: t('confirm', -1) })).toEqual(['That link has expired.', '这个链接已经失效。']); expect((await h1('unsubscribed', { t: t('undo', -1) }))[0]).toBe('You’re off the list.')
    const late = await show('confirm', { t: t('undo', -1) }); expect(late.h1).toBe('That button no longer works.'); expect(late.html).toContain('It worked for one hour after you left.'); expect(late.html).not.toContain('7 days')
    const { signReaderGrant: sign } = await import('@/lib/secret'), back = { t: sign({ email: 'li@example.com', language: 'en', frequency: 'daily', purpose: 'return', exp: Date.now() - 1 }) }
    expect((await show('confirm', back)).html).toContain('The button in that email worked for 7 days.'); expect((await show('confirm', { ...back, page: 'zh' })).html).toContain('邮件里的按钮只在7天内有效。')
    expect((await show('confirm', { t: t('confirm', -1) })).html).toContain('Confirm links work for 7 days.')
  })
  it('a link that fails its signature keeps its message, and the address is not repeated', async () => {
    const a = await show('preferences', { email: 'li@example.com', token: '0'.repeat(64), lang: 'zh' }), b = await show('preferences', Object.fromEntries(a.twin.searchParams))
    expect([a.h1, b.h1]).toEqual(['这个链接不完整。', 'That link is not complete.']); expect(a.html + b.html).not.toContain('li%40example.com')
  })
  it('reading the settings in English does not pick English for the emails', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const { signReader } = await import('@/lib/secret')
    await w.addReader('li@example.com', { language: 'zh' })
    expect((await show('preferences', { email: 'li@example.com', token: signReader('li@example.com'), page: 'en' })).html).toMatch(/<input type="radio" name="lang" checked="" value="zh"|<input type="radio" name="lang" value="zh" checked=""/)
  })
})
