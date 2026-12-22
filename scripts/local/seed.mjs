// Fake readers, real issues. The addresses are all @example.com, and the
// issues are the ones already published on the queue branch.
import { execFileSync } from 'node:child_process'

function git(...args) { return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 24 }) }

export function queuedIssues(ref = 'origin/queue') {
  try {
    const files = git('ls-tree', '-r', '--name-only', ref, 'queue/').split('\n').filter(f => /\d{4}-\d{2}-\d{2}\.(en|zh)\.json$/.test(f))
    return files.map(f => {
      const [, date, language] = /(\d{4}-\d{2}-\d{2})\.(en|zh)\.json$/.exec(f)
      return { date, language, ...JSON.parse(git('show', `${ref}:${f}`)) }
    })
  } catch { return [] }
}

const slugify = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date())

export async function seed(pg, { readers = 24 } = {}) {
  const set = (k, v) => pg.query(`INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [k, v])
  await set('autosend_enabled', 'true')
  await set('schedule_frequency', 'daily')
  await set('from_email', 'brief@example.com')
  await set('owner_email', 'owner@example.com')
  for (let i = 0; i < readers; i++) {
    await pg.query(`INSERT INTO subscribers (name, email, status, language, frequency) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
      [`Reader ${i}`, `reader${i}@example.com`, i % 11 === 10 ? 'unsubscribed' : 'active', i % 4 === 3 ? 'zh' : 'en', i % 3 === 2 ? 'weekly' : 'daily'])
  }
  const issues = queuedIssues()
  for (const en of issues.filter(i => i.language === 'en')) {
    const zh = issues.find(i => i.date === en.date && i.language === 'zh')
    await pg.query(`INSERT INTO drafts (subject, body_markdown, language, issue_date, preview_sent_at) VALUES ($1,$2,'en',$3,now())`, [en.subject, en.bodyMarkdown, en.date])
    if (zh) await pg.query(`INSERT INTO drafts (subject, body_markdown, language, issue_date) VALUES ($1,$2,'zh',$3)`, [zh.subject, zh.bodyMarkdown, en.date])
    await pg.query(`INSERT INTO sent_emails (subject, body_markdown, slug, issue_date, sent_at, recipient_count, status, subject_zh, body_markdown_zh) VALUES ($1,$2,$3,$4,$5,$6,'sent',$7,$8) ON CONFLICT DO NOTHING`,
      [en.subject, en.bodyMarkdown, slugify(en.subject), en.date, `${en.date}T11:04:00Z`, 21, zh?.subject ?? null, zh?.bodyMarkdown ?? null])
  }
  const last = issues.filter(i => i.language === 'en').at(-1)
  if (last) {
    const zh = issues.find(i => i.date === last.date && i.language === 'zh')
    await pg.query(`INSERT INTO drafts (subject, body_markdown, language, issue_date, preview_sent_at) VALUES ($1,$2,'en',$3,now())`, [last.subject, last.bodyMarkdown, today()])
    if (zh) await pg.query(`INSERT INTO drafts (subject, body_markdown, language, issue_date) VALUES ($1,$2,'zh',$3)`, [zh.subject, zh.bodyMarkdown, today()])
  }
  return issues.length
}
