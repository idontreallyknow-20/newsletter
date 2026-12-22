import { describe, expect, it, vi } from 'vitest'
import { markdownToHtml, safeUrl } from '@/lib/markdown'
import { markdownToText } from '@/lib/email-text'
import { buildEmailHtml, emailBytes, MAX_EMAIL_BYTES } from '@/lib/email-template'
import { classify, formatFrom } from '@/lib/email'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))

const mail = (bodyMarkdown: string, extra: object = {}) => buildEmailHtml({ newsletterName: 'Daily Brief', subject: 'S', bodyHtml: markdownToHtml(bodyMarkdown, w.BASE), unsubscribeUrl: 'https://x.test/unsubscribe', ...extra })

describe('markdown is treated as untrusted', () => {
  it.each([
    '[x](javascript:alert(1))', '[x](JaVaScRiPt:alert(1))', '[x](java\tscript:alert(1))', '[x](&#106;avascript:alert(1))', '[x](data:text/html,<script>1</script>)', '[x](vbscript:x)', '[x](//evil.test)',
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<a href="javascript:alert(1)">x</a>', '![x](javascript:alert(1))', '![x](http://tracker.test/a.png)', '[x](https://a.test/" onmouseover="alert(1))', '<style>body{display:none}</style>', '<iframe src="https://evil.test"></iframe>',
  ])('%s', md => {
    const html = markdownToHtml(md)
    expect(html).not.toMatch(/<(script|style|iframe)|\son\w+\s*=\s*["a-z]|(href|src)="(?!https:\/\/a\.test)/i)
  })
  it('keeps ordinary links, and makes site links whole for email', () => {
    expect(markdownToHtml('[a](https://a.test/?x=1&y=2) [b](/about) [c](mailto:a@example.com)', w.BASE)).toContain('href="https://a.test/?x=1&amp;y=2"')
    expect(markdownToHtml('[b](/about)', w.BASE)).toContain(`href="${w.BASE}/about"`)
    expect(markdownToHtml('[b](/about)')).toContain('href="/about"')
    expect(safeUrl('mailto:a@example.com')).toBe('mailto:a@example.com')
  })
  it('broken markdown still makes a page', () => expect(() => markdownToHtml('**bold [link](( | a | b\n|--\n```\nnever closed <div')).not.toThrow())
})

describe('bold beside Chinese', () => {
  it.each([
    ['**CPI-trim（截尾均值通胀）**每个月去掉两头。', '<strong>CPI-trim（截尾均值通胀）</strong>每个月去掉两头。'],
    ['这叫**“点阵图”**，也叫**（dot plot）**表。', '这叫<strong>“点阵图”</strong>，也叫<strong>（dot plot）</strong>表。'],
    ['看**[报道](https://a.test/x)（英文）**吧', '看<strong><a href="https://a.test/x">报道</a>（英文）</strong>吧'],
    ['央行***加息。***然后', '央行<strong><em>加息。</em></strong>然后'],
    ['a **bold** and `**代码**` and \\*\\*星\\*\\*', 'a <strong>bold</strong> and <code>**代码**</code> and **星**'],
    ['3 ** 4 是 ** 5', '3 ** 4 是 ** 5'],
  ])('%s', (md, html) => { expect(markdownToHtml(md).trim()).toBe(`<p>${html}</p>`) })
  it('the plain text and the inbox carry no asterisks', () => {
    const md = '**CPI-median（中位数通胀）**是排在中间的那个。'
    expect(markdownToText(md)).toBe('CPI-median（中位数通胀）是排在中间的那个。'); expect(mail(md, { language: 'zh' })).not.toContain('**')
  })
})

describe('odd issues', () => {
  it('quotes and angle brackets in the subject are shown, not run', () => {
    const html = mail('Hi', { subject: `"Rates" <up> & 'away'` })
    expect(html).toContain('&quot;Rates&quot; &lt;up&gt; &amp; &#39;away&#39;'); expect(html).not.toContain('<up>')
  })
  it('a line break in the subject or sender name can not add a header', async () => {
    expect(formatFrom({ fromName: 'Joe\r\nBcc: x@example.com', fromEmail: 'a@example.com' })).not.toMatch(/[\r\n]/)
    expect(formatFrom({ fromName: 'Joseph, "Daily" <x>', fromEmail: 'a@example.com' })).toBe('"Joseph, Daily x" <a@example.com>')
    expect(formatFrom({ fromName: 'Joseph', fromEmail: 'a@example.com' })).toBe('Joseph <a@example.com>')
    expect(formatFrom({ fromName: '每日简报', fromEmail: 'a@example.com' })).toBe('每日简报 <a@example.com>')
  })
  it('no subject, long words, tables, right-to-left text and a missing image all build', () => {
    const html = mail(`${'x'.repeat(400)}\n\n| a | b |\n|---|--:|\n| 1 | 2 |\n\nمرحبا\n\n![A chart of rates](https://a.test/gone.png)`, { subject: undefined })
    expect(html).toContain('overflow-wrap: anywhere'); expect(html).toContain('text-align:right'); expect(html).toContain('alt="A chart of rates"'); expect(html).toContain('مرحبا')
  })
  it('every tag from markdown carries its own style, for apps that drop the style block', () => {
    const html = mail('Lead **term**\n\n## H\n\n- one\n\n> q\n\n[l](https://a.test)').replace(/<style>[\s\S]*<\/style>/, '')
    for (const tag of ['p', 'h2', 'ul', 'li', 'strong', 'blockquote', 'a']) expect(html).not.toMatch(new RegExp(`<${tag}(?![^>]*style=)[ >]`))
  })
  it('no tag ever gets two style attributes, buttons included', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const { confirmEmail, welcomeEmail } = await import('@/lib/mails')
    const r = { email: 'a@example.com', language: 'en', frequency: 'daily' } as const
    for (const html of [confirmEmail({}, r).html, welcomeEmail({}, r).html, mail('[l](https://a.test "t") ![i](https://a.test/i.png)')]) expect(html).not.toMatch(/<[^>]*\sstyle="[^>]*\sstyle="/)
  })
  it('a long real issue stays far under the size where Gmail cuts', () => {
    expect(emailBytes(mail((w.BODY + '\n\n').repeat(8), { mailingAddress: 'PO Box 1', previewText: 'x' }))).toBeLessThan(MAX_EMAIL_BYTES / 2)
  })
  it('the Chinese edition has no italics and keeps full-width punctuation', () => {
    const html = mail('央行*今天*加息。', { language: 'zh' })
    expect(html).not.toContain('font-style:italic'); expect(html).toContain('加息。')
  })
})

describe('plain text', () => {
  it('reads as text, with links written out', () => {
    expect(markdownToText('Hi **you** &amp; [the Bank](https://a.test).\n\n## What\n\n1. one\n2. two\n\n| a | b |\n|--|--|\n| 1 | 2 |\n\n<b>x</b>')).toBe('Hi you & the Bank (https://a.test).\n\nWhat\n----\n\n1. one\n2. two\n\na | b\n1 | 2\n\nx')
  })
})

describe('what a Resend error means', () => {
  it.each([
    [{ statusCode: 429, name: 'rate_limit_exceeded' }, 'busy'], [{ statusCode: 429, name: 'daily_quota_exceeded' }, 'stop'], [{ statusCode: 429, name: 'monthly_quota_exceeded' }, 'stop'],
    [{ statusCode: 500, name: 'internal_server_error' }, 'unknown'], [{ statusCode: null, name: 'application_error' }, 'unknown'], [{ statusCode: 401, name: 'invalid_api_key' }, 'stop'],
    [{ statusCode: 422, name: 'validation_error' }, 'rejected'], [{ statusCode: 409, name: 'invalid_idempotent_request' }, 'accepted'], [{ statusCode: 409, name: 'concurrent_idempotent_requests' }, 'unknown'],
  ])('%o', (e, kind) => expect(classify(e).kind).toBe(kind))
})

describe('words that must not appear in any email', () => {
  it('no claim that Joseph writes it by hand, no school or town, no em dash, in either language', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const m = await import('@/lib/mails')
    for (const language of ['en', 'zh'] as const) for (const make of [m.welcomeEmail, m.confirmEmail, m.returnEmail]) {
      const { html, text, subject } = make({ reply_to: 'r@example.com', mailing_address: 'PO Box 1' }, { email: 'a@example.com', language, frequency: 'weekly' })
      for (const s of [html.replace(/<style>[\s\S]*?<\/style>/, ''), text, subject]) expect(s).not.toMatch(/school|上学|Richmond|列治文|Grade|written by|I write|—|–|passionate|seamless|unlock|leverage/i)
      expect(html).toContain('PO Box 1'); expect(text).toContain('PO Box 1'); expect(text).toMatch(/\bAI\b/)
    }
  })
  it('invites a reply only when there is an inbox to reply to', async () => {
    process.env.EMAIL_TOKEN_SECRET = w.SECRET
    const { welcomeEmail } = await import('@/lib/mails')
    const r = { email: 'a@example.com', language: 'en', frequency: 'daily' } as const
    expect(welcomeEmail({}, r).text).not.toMatch(/reply/i)
    expect(welcomeEmail({ reply_to: 'r@example.com' }, r).text).toMatch(/Hit reply/)
  })
})
