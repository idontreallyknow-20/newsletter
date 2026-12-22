// RENDER_TO=/some/folder npm run test:email -- render   writes every kind of email there as .html and .txt.
import fs from 'node:fs'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import * as w from './harness'

vi.mock('@/lib/db', async () => ({ db: (await import('./harness')).db }))

it.skipIf(!process.env.RENDER_TO)('writes every kind of email', async () => {
  process.env.EMAIL_TOKEN_SECRET = w.SECRET; process.env.NEXT_PUBLIC_BASE_URL = 'https://dailybriefhq.com'
  const dir = process.env.RENDER_TO!; fs.mkdirSync(dir, { recursive: true })
  const { welcomeEmail, confirmEmail, returnEmail } = await import('@/lib/mails')
  const { issueComposer } = await import('@/lib/send-issue')
  const { previewBanner } = await import('@/lib/preview')
  const s = { mailing_address: 'PO Box 000, Example ON  A1A 1A1', reply_to: 'replies@example.com' }
  const put = (name: string, m: { html: string; text: string }) => { fs.writeFileSync(path.join(dir, `${name}.html`), m.html); fs.writeFileSync(path.join(dir, `${name}.txt`), m.text); expect(m.html.length).toBeLessThan(100_000) }
  const issue = (lang: string) => JSON.parse(fs.readFileSync(path.join(dir, `source.${lang}.json`), 'utf8'))
  const en = issue('en'), zh = issue('zh')
  const row = { subject: en.subject, previewText: null, bodyMarkdown: en.bodyMarkdown, subjectZh: zh.subject, previewTextZh: null, bodyMarkdownZh: zh.bodyMarkdown, slug: 'an-issue', issueDate: '2026-12-10', sentAt: new Date() }
  const hard = 'Long words and links: https://example.com/' + 'a'.repeat(120) + '\n\n## A table\n\n| Country | Rate | Change |\n|---|--:|--:|\n| Canada | 2.75% | +0.25 |\n| United States | 4.00% | +0.25 |\n\n> A quote from someone real.\n\n![Chart: policy rate since 2022](https://example.com/missing.png)\n\n1. First\n2. Second with **a term** in it\n\n---\n\nمرحبا بالعالم'
  for (const language of ['en', 'zh'] as const) {
    const r = { email: 'reader@example.com', language, frequency: 'daily' as const }
    put(`issue-${language}`, issueComposer(s, row)(r))
    put(`welcome-${language}`, welcomeEmail(s, r)); put(`confirm-${language}`, confirmEmail(s, r)); put(`return-${language}`, returnEmail(s, r))
  }
  put('hard-en', issueComposer(s, { ...row, subject: 'A very long subject "with quotes" & <brackets> that keeps going well past the point where any sensible editor would stop', bodyMarkdown: hard, bodyMarkdownZh: null })({ email: 'r@example.com', language: 'en' }))
  put('english-for-zh', issueComposer({}, { ...row, bodyMarkdownZh: null })({ email: 'r@example.com', language: 'zh' }))
  const plain = issueComposer({}, row)({ email: 'r@example.com', language: 'en' })
  const banner = previewBanner({ issueDate: '2026-12-10', skipUrl: 'https://x.test/skip', previewUrl: 'https://x.test/preview', warnings: ['This issue is 120 KB. Gmail cuts emails off at about 100 KB, which would hide the unsubscribe link. Shorten it.'] })
  put('owner-preview', { text: '', html: plain.html.replace('<!-- Headline -->', `<tr><td class="pad" style="padding:22px 40px 0;">${banner}</td></tr>`) })
})
