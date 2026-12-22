import { ARTICLES } from '@/lib/articles'
import { dailyIssues, type DailyIssue } from '@/lib/archive'
import { byline, speaksAsI } from '@/lib/byline'
import { COPY } from '@/lib/copy'
import { describe } from '@/lib/describe'
import { markdownToHtml } from '@/lib/markdown'
import { SITE_URL, SITE_DESCRIPTION } from '@/lib/seo'

export const revalidate = 300

const esc = (s: string) => s.replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!)
const cdata = (s: string) => `<![CDATA[${s.replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`

/** Who wrote it, as the page says it. */
const signed = (i: DailyIssue) => { const t = COPY.en.issue; return `<p><em>${esc(`${t[byline(i, 'en')]}${i.writtenBy === 'ai' && speaksAsI(i.date, i.body) ? ` ${t.voice}` : ''}`)}</em></p>` }

/** The 50 newest issues, daily ones in full. */
export async function GET() {
  const items = [
    ...(await dailyIssues()).map(i => ({ title: i.subject, link: `${SITE_URL}/issues/${i.slug}`, desc: describe(i, 'en'), date: new Date(`${i.date}T12:00:00Z`), html: signed(i) + markdownToHtml(i.body, SITE_URL) })),
    ...ARTICLES.map(a => ({ title: a.title, link: `${SITE_URL}/issues/${a.slug}`, desc: a.summary, date: new Date(`${a.date} 12:00 UTC`), html: '' })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 50)

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
  <title>Daily Brief</title>
  <link>${SITE_URL}</link>
  <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />
  <description>${esc(SITE_DESCRIPTION)}</description>
  <language>en-ca</language>
${items.map(i => `  <item>
    <title>${esc(i.title)}</title>
    <link>${i.link}</link>
    <guid>${i.link}</guid>
    <pubDate>${i.date.toUTCString()}</pubDate>
    <description>${esc(i.desc)}</description>${i.html ? `\n    <content:encoded>${cdata(i.html)}</content:encoded>` : ''}
  </item>`).join('\n')}
</channel>
</rss>`
  return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8' } })
}
