export const dynamic = 'force-dynamic'

import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { drafts } from '@/lib/schema'
import { verifyAction } from '@/lib/secret'
import { ensureSchema } from '@/lib/ensure-schema'
import { errorMessage, logRun } from '@/lib/cron'
import { escapeHtml, formatIssueDate } from '@/lib/email-template'
import { readFields } from '@/lib/form'
import { findIssue } from '@/lib/send-issue'

// Self-contained: Joseph opens this half awake, from an email, on a phone.
function page(title: string, body: string, status = 200) {
  return new Response(
    `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0E1526;color:#F4F5F2;font:18px/1.5 "Libre Franklin","Helvetica Neue",Helvetica,Arial,sans-serif}
main{width:min(100% - 40px,440px);padding:32px 0}h1{font:bold 34px/1.1 Georgia,serif;margin:0 0 14px;letter-spacing:-0.02em}p{margin:0 0 14px;color:#C9CED8}a{color:#FFCF70}
button{display:block;width:100%;min-height:60px;margin:22px 0 18px;border:0;background:#F0431E;color:#15181E;font-family:inherit;font-size:20px;font-weight:bold;line-height:1.2;cursor:pointer}button:focus-visible,a:focus-visible{outline:3px solid #FFCF70;outline-offset:3px}</style></head>
<body><main><h1>${title}</h1>${body}</main></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
  )
}

async function check(fields: { get(name: string): string | null }) {
  const date = fields.get('date') ?? '', token = fields.get('token') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !verifyAction(`skip:${date}`, token)) {
    return { fail: page('That link did not work', '<p>The skip link is damaged or was made for a different day.</p><p><a href="/preview">Skip from the dashboard</a></p>', 400) }
  }
  await ensureSchema()
  const issue = await findIssue({ issueDate: date })
  if (issue && issue.status !== 'failed') return { fail: page('Too late to skip', `<p>The issue for ${formatIssueDate(date)} already went out.</p><p><a href="/dashboard">Open the dashboard</a></p>`, 409) }
  const [draft] = await db.select({ id: drafts.id, subject: drafts.subject, skippedAt: drafts.skippedAt }).from(drafts)
    .where(and(eq(drafts.issueDate, date), eq(drafts.language, 'en'))).limit(1)
  return { date, token, draft }
}

const broke = (err: unknown) => {
  console.error('[skip]', errorMessage(err))
  return page('Something broke', '<p>The skip was not saved, so the issue will still go out. Turn off automatic sending in <a href="/schedule">Schedule</a> to stop it.</p>', 500)
}
const done = (date: string) => page('Skipped', `<p>Nothing goes out for ${formatIssueDate(date)}. The next issue is not affected.</p><p>Changed your mind? <a href="/preview">Restore it in the dashboard</a></p>`)

/** Shows one button. Opening the link, or a mail scanner opening it, skips nothing. */
export async function GET(req: Request) {
  try {
    const { fail, date, token, draft } = await check(new URL(req.url).searchParams)
    if (fail) return fail
    if (draft?.skippedAt) return done(date)
    return page(`Skip ${formatIssueDate(date)}?`, `${draft?.subject ? `<p>${escapeHtml(draft.subject)}</p>` : ''}<p>Nobody gets this issue if you skip it.</p>
<form method="post" action="/api/skip"><input type="hidden" name="date" value="${date}"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Skip this send</button></form><p><a href="/preview">Leave it and open the dashboard</a></p>`)
  } catch (err) { return broke(err) }
}

export async function POST(req: Request) {
  try {
    const { fail, date, draft } = await check(await readFields(req))
    if (fail) return fail
    if (draft) {
      if (!draft.skippedAt) await db.update(drafts).set({ skippedAt: new Date() }).where(eq(drafts.id, draft.id))
    } else {
      // No draft yet. Park a placeholder so the send step still stops.
      await db.insert(drafts).values({ language: 'en', issueDate: date, skippedAt: new Date(), subject: null, bodyMarkdown: null })
    }
    if (!draft?.skippedAt) await logRun({ job: 'skip', issueDate: date, status: 'ok', message: 'Owner skipped the send from the email' })
    return done(date)
  } catch (err) { return broke(err) }
}
