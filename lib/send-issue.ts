// Sending one issue to everyone who should get it, once each.
//
// The rules, and what keeps them:
//  - Every reader has one row in `deliveries` before the first request goes out.
//    The unique index on (issue, email) is why nobody can be queued twice.
//  - A row is marked 'sending' with its batch key before the request leaves. If
//    the server dies there, the next run repeats that exact request with the
//    same key, and Resend answers without mailing anyone again.
//  - A request whose answer never came is "unknown", not "failed". It is only
//    ever repeated with its own key, and never after the key has expired.
//  - Readers who left, bounced or complained are dropped right before each batch.
//  - lock_until lets only one run work on an issue at a time.
//  - The owner can stop a day or turn automatic sending off at any moment: it is
//    asked when the issue is made and again before every batch.
import { createHash } from 'crypto'
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm'
import { blamesAddress, onTheList, plain, stillOn } from '@/lib/address'
import { db } from '@/lib/db'
import { deliveries, sentEmails, type Delivery, type SentEmail } from '@/lib/schema'
import { buildEmailHtml, buildEmailText, emailBytes, MAX_EMAIL_BYTES, type EmailLanguage } from '@/lib/email-template'
import { sendBatch, type OutgoingEmail } from '@/lib/email'
import { markdownToHtml } from '@/lib/markdown'
import { markdownToText } from '@/lib/email-text'
import { readerLinks } from '@/lib/links'
import { signingSecret } from '@/lib/secret'
import { mailSender, senderFrom } from '@/lib/cron'
import { slugify, uniqueSlug } from '@/lib/slug'
import { oneLine } from '@/lib/settings'
import { erasedMark } from '@/lib/erase'
import { revalidateSite } from '@/lib/revalidate'

const BATCH = 100
/** Longer than any function can run, so a lock never outlives its owner by much and never expires under it. */
const LOCK_MS = 90_000
/** Resend keeps idempotency keys for 24 hours. Past this, repeating an unknown batch could mail people twice. */
const KEY_LIFE_MS = 23 * 3_600_000

type Settings = Record<string, string>

export interface Edition { subject: string; previewText?: string | null; bodyMarkdown: string; writtenBy?: string | null }

export interface NewIssue {
  /** Set for the scheduled daily issue: one per day. */
  issueDate?: string
  /** Set for a send from Compose: the same send twice is one send. */
  sendKey?: string
  /** Toronto date, for the slug when the subject is taken. */
  date: string
  en: Edition
  zh?: Edition | null
  frequencies: string[]
  languages: string[]
  /** Nobody pressed Send, so a stop on the day wins, also one from a second ago. */
  unlessStopped?: boolean
}

export interface Report {
  id: number
  status: 'sent' | 'partial' | 'failed'
  /** Readers who have it, over all runs. */
  sent: number
  /** Readers this run mailed. */
  sentNow: number
  /** Refused or not reached yet, and nobody of these has it. */
  missed: number
  /** Of those, the ones whose address the mail service refused. They are only tried again when the owner presses a button. */
  refused: number
  /** We never heard back about them, so they may have it. */
  unknown: number
  /** Of those, the ones a run can ask about again with the same key. For the others it is too old to repeat safely. */
  asking: number
  /** This run asked the mail service something, or the number of people without it is another one than before. */
  news: boolean
  /** Left out: they left the list before their turn, or have this text already. */
  skipped: number
  errors: string[]
  /** An older version stopped partway and kept no list, so nobody can say who has it. */
  noRecord?: boolean
  /** The owner stopped the day, or turned automatic sending off, so whoever is left was not mailed. */
  stopped?: 'skipped' | 'autosend_off'
}

/** Is there an edition too long for Gmail? Returns the size in KB, or null when it is fine. */
export function tooLong(html: string): number | null {
  const bytes = emailBytes(html)
  return bytes > MAX_EMAIL_BYTES ? Math.round(bytes / 1000) : null
}

export function sendKeyFor(parts: { date: string; subject: string; body: string; frequencies: string[]; languages: string[] }): string {
  return createHash('sha256').update(JSON.stringify([parts.date, parts.subject, parts.body, [...parts.frequencies].sort(), [...parts.languages].sort()])).digest('hex')
}

/** Did the owner stop this day? With `since`, only a stop from after that moment counts. */
const stoppedOn = (issueDate: string, since?: Date) =>
  sql`EXISTS (SELECT 1 FROM drafts WHERE issue_date = ${issueDate} AND language = 'en' AND skipped_at IS NOT NULL ${since ? sql`AND skipped_at > ${since.toISOString()}::timestamp` : sql``})`

/** Asked again during a run: the settings it started with may be a minute old. */
const switchedOff = sql`NOT EXISTS (SELECT 1 FROM settings WHERE key = 'autosend_enabled' AND value = 'true')`

const trimmed = (column: string) => sql`btrim(${sql.raw(column)}, E' \\n\\r\\t')`

/**
 * Does this address already have this text from another issue of the last week,
 * or might it? A request nobody answered (batch_key is still there) may have
 * arrived, so it counts. Someone who was erased is known by their mark only.
 */
function alreadyHas(reader: { email: SQL; language: SQL }, issue: { en: string; zh: string | null; since: Date; id?: number }): SQL {
  return sql`EXISTS (
    SELECT 1 FROM deliveries x JOIN sent_emails e ON e.id = x.sent_email_id
    WHERE ${plain(sql`x.email`)} IN (${plain(reader.email)}, ${erasedMark(plain(reader.email))}) AND (x.status IN ('sent', 'sending') OR x.batch_key IS NOT NULL)
      AND e.id <> ${issue.id ?? 0} AND e.sent_at > ${issue.since.toISOString()}::timestamp
      AND (${trimmed('e.body_markdown')} = ${issue.en} OR (${reader.language} = 'zh' AND ${issue.zh}::text IN (${trimmed('e.body_markdown')}, ${trimmed('e.body_markdown_zh')}))))`
}
const WEEK_MS = 7 * 86_400_000

/**
 * Record the issue and its whole audience in one statement, so there is never
 * an issue without its readers. Returns null when this day or this send already
 * exists, or the day was stopped. Someone who already has the same text in the last week is left out.
 * So is everyone who was on the list when an older version sent it: that one
 * kept no record of who got what. Spaces and line ends do not make a new text.
 * An issue that reached nobody blocks nothing.
 */
export async function createIssue(issue: NewIssue): Promise<{ id: number; readers: number } | null> {
  const { zh } = issue, en = { ...issue.en, bodyMarkdown: issue.en.bodyMarkdown.trim() }
  const subject = oneLine(en.subject, 250)
  const slug = await uniqueSlug(subject, issue.date)
  const now = new Date().toISOString()
  const list = (values: string[]) => sql.join(values.map(v => sql`${v}`), sql`, `)
  const { rows } = await db.execute(sql`
    WITH issue AS (
      INSERT INTO sent_emails (subject, preview_text, body_html, body_markdown, subject_zh, preview_text_zh, body_markdown_zh, written_by, written_by_zh, slug, issue_date, send_key, recipient_count, status, sent_at)
      SELECT ${subject}, ${en.previewText ?? null}, ${markdownToHtml(en.bodyMarkdown)}, ${en.bodyMarkdown},
        ${zh ? oneLine(zh.subject, 250) : null}, ${zh?.previewText ?? null}, ${zh?.bodyMarkdown ?? null}, ${en.writtenBy ?? null}, ${zh?.writtenBy ?? null},
        ${slug}, ${issue.issueDate ?? null}, ${issue.sendKey ?? null}, 0, 'sending', ${now}::timestamp
      WHERE ${issue.unlessStopped && issue.issueDate ? sql`NOT ${stoppedOn(issue.issueDate)}` : sql`true`}
      ON CONFLICT DO NOTHING
      RETURNING id
    ), readers AS (
      INSERT INTO deliveries (sent_email_id, issue_date, subscriber_id, email, language, created_at, updated_at)
      SELECT issue.id, ${issue.issueDate ?? null}, s.id, btrim(s.email), s.language, ${now}::timestamp, ${now}::timestamp
      FROM issue CROSS JOIN subscribers s
      WHERE ${onTheList('s')} AND s.frequency IN (${list(issue.frequencies)}) AND s.language IN (${list(issue.languages)})
        AND NOT ${alreadyHas({ email: sql`s.email`, language: sql`s.language` }, { en: en.bodyMarkdown, zh: zh?.bodyMarkdown.trim() ?? null, since: new Date(Date.now() - WEEK_MS) })}
        AND NOT EXISTS (
          SELECT 1 FROM sent_emails o WHERE o.status <> 'failed' AND NOT (o.status = 'sent' AND COALESCE(o.recipient_count, 1) = 0) AND o.sent_at >= (SELECT min(j.created_at) FROM subscribers j WHERE ${plain(sql`j.email`)} = ${plain(sql`s.email`)}) AND ${trimmed('o.body_markdown')} = ${en.bodyMarkdown}
            AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.sent_email_id = o.id))
      ORDER BY s.id
      ON CONFLICT DO NOTHING
      RETURNING id
    )
    SELECT issue.id, (SELECT count(*)::int FROM readers) AS readers FROM issue`)
  const row = rows[0] as { id: number; readers: number } | undefined
  return row ? { id: Number(row.id), readers: Number(row.readers) } : null
}

/** No run is working on this issue. */
const free = () => sql`(${sentEmails.lockUntil} IS NULL OR ${sentEmails.lockUntil} < ${new Date().toISOString()}::timestamp)`

/** It has a list, and nobody on it has the issue or might. */
const untouched = (id: typeof sentEmails.id) => sql`EXISTS (SELECT 1 FROM deliveries d WHERE d.sent_email_id = ${id}) AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.sent_email_id = ${id} AND (d.status IN ('sent', 'sending') OR d.batch_key IS NOT NULL))`

/**
 * The first try reached nobody and the text has changed since: send the new
 * one. False when anyone has the old text, or might.
 */
export async function reviseUnsent(id: number, en: Edition, zh: Edition | null): Promise<boolean> {
  const rows = await db.update(sentEmails).set({
    subject: oneLine(en.subject, 250), previewText: en.previewText ?? null, bodyMarkdown: en.bodyMarkdown.trim(), bodyHtml: markdownToHtml(en.bodyMarkdown), writtenBy: en.writtenBy ?? null,
    subjectZh: zh ? oneLine(zh.subject, 250) : null, previewTextZh: zh?.previewText ?? null, bodyMarkdownZh: zh?.bodyMarkdown ?? null, writtenByZh: zh?.writtenBy ?? null,
  }).where(and(eq(sentEmails.id, id), eq(sentEmails.status, 'failed'), free(), // a run that is mailing the old text right now keeps it
    untouched(sentEmails.id),
  )).returning({ id: sentEmails.id })
  return rows.length > 0
}

/** The two texts of an issue or an edition, without what only spacing changes. */
export const sameText = (a: { subject: string; bodyMarkdown: string | null }, b: { subject: string; bodyMarkdown: string | null }) =>
  oneLine(a.subject, 250) === oneLine(b.subject, 250) && (a.bodyMarkdown ?? '').trim() === (b.bodyMarkdown ?? '').trim()

/** Would this issue go out the way it is saved now, in both editions? What a refused run stored is only right until somebody fixes something. */
export function sameIssue(out: SentEmail, en: Edition, zh: Edition | null): boolean {
  const extras = (a: { previewText?: string | null; writtenBy?: string | null }) => `${a.previewText ?? ''}\n${a.writtenBy ?? ''}`
  const outZh = out.bodyMarkdownZh ? { subject: out.subjectZh ?? '', bodyMarkdown: out.bodyMarkdownZh, previewText: out.previewTextZh, writtenBy: out.writtenByZh } : null
  return sameText(out, en) && extras(out) === extras(en) && (zh && outZh ? sameText(outZh, zh) && extras(outZh) === extras(zh) : !zh === !outZh)
}

/**
 * A run that died before its first request reached nobody. That is a failed
 * issue like any other: its day can be stopped, its text can change, and the
 * site doesn't show it. Waits until no run can still be on it.
 */
export async function closeDead() {
  const closed = await db.update(sentEmails).set({ status: 'failed' }).where(and(eq(sentEmails.status, 'sending'),
    sql`COALESCE(${sentEmails.lockUntil}, ${sentEmails.sentAt} + interval '${sql.raw(String(LOCK_MS))} milliseconds') < ${new Date().toISOString()}::timestamp`, untouched(sentEmails.id),
  )).returning({ id: sentEmails.id })
  // A refused address the owner took off the list is not waiting for anything. Without it, everyone may have the issue.
  await db.execute(sql`UPDATE deliveries d SET status = 'skipped', error = 'No longer on the list', updated_at = ${new Date().toISOString()}::timestamp
    WHERE d.status = 'failed' AND NOT d.retryable AND d.batch_key IS NULL AND NOT ${stillOn(sql`d.email`)}`)
  await db.update(sentEmails).set({ status: 'sent' }).where(and(eq(sentEmails.status, 'partial'), free(),
    sql`EXISTS (SELECT 1 FROM deliveries d WHERE d.sent_email_id = ${sentEmails.id}) AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.sent_email_id = ${sentEmails.id} AND d.status IN ('queued', 'sending', 'failed'))`))
  if (closed.length) revalidateSite()
}

export async function findIssue(by: { id?: number; issueDate?: string; sendKey?: string }): Promise<SentEmail | null> {
  const where = by.id !== undefined ? eq(sentEmails.id, by.id) : by.issueDate ? eq(sentEmails.issueDate, by.issueDate) : by.sendKey ? eq(sentEmails.sendKey, by.sendKey) : null
  if (!where) return null
  if (by.issueDate) await closeDead()
  const [row] = await db.select().from(sentEmails).where(where).limit(1)
  return row ?? null
}

/** The email for each language, ready for one reader's links. Same input, same bytes: a repeated request must match. */
export function issueComposer(s: Settings, issue: Pick<SentEmail, 'subject' | 'previewText' | 'bodyMarkdown' | 'subjectZh' | 'previewTextZh' | 'bodyMarkdownZh' | 'slug' | 'issueDate' | 'sentAt'> & Partial<Pick<SentEmail, 'writtenBy' | 'writtenByZh'>>) {
  const { newsletterName, baseUrl, mailingAddress, replyTo } = senderFrom(s)
  const cache = new Map<string, { edition: Edition; html: string; text: string; own: boolean }>()
  const edition = (language: EmailLanguage) => {
    const hit = cache.get(language)
    if (hit) return hit
    const own = language === 'en' || !!issue.bodyMarkdownZh
    const e: Edition = language === 'zh' && issue.bodyMarkdownZh
      ? { subject: issue.subjectZh || issue.subject, previewText: issue.previewTextZh, bodyMarkdown: issue.bodyMarkdownZh }
      : { subject: issue.subject, previewText: issue.previewText, bodyMarkdown: issue.bodyMarkdown ?? '' }
    const made = { edition: e, html: markdownToHtml(e.bodyMarkdown, baseUrl), text: markdownToText(e.bodyMarkdown, baseUrl), own }
    cache.set(language, made)
    return made
  }
  return (reader: { email: string; language: string }): OutgoingEmail => {
    const language: EmailLanguage = reader.language === 'zh' ? 'zh' : 'en'
    const { edition: e, html, text, own } = edition(language)
    const links = readerLinks(reader.email, baseUrl)
    const slug = issue.slug || slugify(issue.subject)
    const shared = {
      newsletterName, language, subject: e.subject, previewText: e.previewText || undefined, siteUrl: baseUrl, mailingAddress, replies: !!replyTo, writtenBy: issue.writtenBy,
      writtenByZh: own ? issue.writtenByZh : 'none', // the English text says nothing about a Chinese edition
      issueDate: issue.issueDate ?? torontoDate(issue.sentAt),
      // Only an issue with a day has a page.
      readOnlineUrl: slug && issue.issueDate ? `${baseUrl}${language === 'zh' && own ? '/zh' : ''}/issues/${slug}` : undefined,
      notice: own ? undefined : '这一期没有中文版，下面是英文原文。',
      unsubscribeUrl: links.unsubscribe, preferencesUrl: links.preferences,
    }
    return {
      to: reader.email, subject: e.subject, unsubscribeUrl: links.oneClick,
      html: buildEmailHtml({ ...shared, bodyHtml: html }),
      text: buildEmailText({ ...shared, bodyText: text }),
    }
  }
}

const torontoDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

const set = (ids: number[], values: Partial<typeof deliveries.$inferInsert>) =>
  ids.length ? db.update(deliveries).set({ ...values, updatedAt: new Date() }).where(inArray(deliveries.id, ids)) : Promise.resolve()

/**
 * Mail everyone on this issue who has not got it. Safe to call again at any
 * time. Returns null when another run is working on it. `byHand`: the owner
 * pressed a button, so refused addresses are tried again and only a stop
 * pressed since then counts.
 */
export async function deliverIssue(id: number, s: Settings, opts: { deadline: number; byHand?: boolean }): Promise<Report | null> {
  signingSecret() // throws here, before anyone is mailed, rather than halfway
  const sender = mailSender(s)
  const started = new Date()
  const [issue] = await db.update(sentEmails).set({ lockUntil: new Date(Date.now() + LOCK_MS) })
    .where(and(eq(sentEmails.id, id), free()))
    .returning()
  if (!issue) return null

  const errors = new Set<string>()
  let sentNow = 0, tried = false, without = 0, stopped: Report['stopped']
  try {
    if (!(await hasRecord(id))) {
      // Sent before readers were tracked one by one. There is no way to know who missed it, so mail nobody.
      const finished = issue.status === 'sent' || issue.status === 'archived'
      if (issue.status === 'sending') await db.update(sentEmails).set({ status: 'partial' }).where(eq(sentEmails.id, id)) // some may have it, so its page stays up
      return { id, status: finished ? 'sent' : issue.status === 'failed' ? 'failed' : 'partial', sent: issue.recipientCount ?? 0, sentNow: 0, missed: 0, refused: 0, unknown: 0, asking: 0, news: false, skipped: 0, noRecord: !finished,
        errors: finished ? [] : ['It was started by an older version of the site, which kept no list of who got it. Nobody was mailed again.'] }
    }
    const compose = issueComposer(s, issue)
    without = short(await deliveryCounts(id))
    const open = await db.select().from(deliveries)
      .where(and(eq(deliveries.sentEmailId, id), inArray(deliveries.status, ['queued', 'sending', 'failed']))).orderBy(asc(deliveries.id))

    // Batches whose answer we never got come first, each with its own old key.
    const waiting = new Map<string, Delivery[]>()
    for (const d of open) if (d.batchKey && d.retryable) waiting.set(d.batchKey, [...(waiting.get(d.batchKey) ?? []), d])
    const fresh = open.filter(d => !d.batchKey && (d.status === 'queued' || d.retryable || opts.byHand))
    const work: { key: string | null; rows: Delivery[] }[] = Array.from(waiting, ([key, rows]) => ({ key, rows }))
    for (let i = 0; i < fresh.length; i += BATCH) work.push({ key: null, rows: fresh.slice(i, i + BATCH) })

    const gotIt = alreadyHas({ email: sql`${deliveries.email}`, language: sql`${deliveries.language}` }, {
      id, en: (issue.bodyMarkdown ?? '').trim(), zh: issue.bodyMarkdownZh?.trim() ?? null, since: new Date(Math.min(Date.now(), issue.sentAt.getTime()) - WEEK_MS),
    })
    let halted = false
    for (const job of work) {
      if (halted || Date.now() + 5_000 > opts.deadline) break
      if (issue.issueDate) {
        const { rows: [{ why }] } = await db.execute(sql`SELECT CASE WHEN ${stoppedOn(issue.issueDate, opts.byHand ? started : undefined)} THEN 'skipped' WHEN ${opts.byHand ? sql`false` : switchedOff} THEN 'autosend_off' END AS why`) as { rows: { why: Report['stopped'] | null }[] }
        if (why) { stopped = why; break }
      }
      if (job.key && Date.now() - (job.rows[0].batchAt?.getTime() ?? 0) > KEY_LIFE_MS) {
        await set(job.rows.map(r => r.id), { status: 'failed', retryable: false, error: 'No answer from the provider at the time, and too late to ask again safely. This reader may have the issue.' })
        continue
      }

      // Anyone who left since the list was made, even a second ago, is out.
      const ids = job.rows.map(r => r.id)
      const active = new Set((await db.select({ id: deliveries.id }).from(deliveries).where(and(inArray(deliveries.id, ids), stillOn(deliveries.email)))).map(r => r.id))
      // The same text may have reached them as another issue since the list was made. An unanswered batch is only ever repeated whole, with its key.
      const had = job.key ? new Set<number>() : new Set((await db.select({ id: deliveries.id }).from(deliveries).where(and(inArray(deliveries.id, ids), gotIt))).map(r => r.id))
      await set(job.rows.filter(r => active.has(r.id) && had.has(r.id)).map(r => r.id), { status: 'skipped', error: 'Already has this text' })
      const go = job.rows.filter(r => active.has(r.id) && !had.has(r.id)), left = job.rows.filter(r => !active.has(r.id))
      if (!job.key) await set(left.map(r => r.id), { status: 'skipped', error: 'No longer on the list' })
      if (go.length === 0) {
        if (job.key) await set(left.map(r => r.id), { status: 'skipped', batchKey: null, error: 'No longer on the list' })
        continue
      }

      const key = job.key ?? `issue-${id}-${go[0].id}-${go[0].attempts + 1}`
      await db.update(deliveries).set({ status: 'sending', batchKey: key, ...(job.key ? {} : { batchAt: new Date() }), attempts: sql`${deliveries.attempts} + 1`, error: null, updatedAt: new Date() })
        .where(inArray(deliveries.id, go.map(r => r.id)))
      tried = true
      const res = await sendBatch(go.map(compose), sender, key, opts.deadline)

      if (res.ok) {
        const okRows = go.filter((_, i) => !res.refused.has(i))
        // When all of them are refused after a try nobody answered, that says nothing about the try. It may have arrived, so the key stays.
        const sure = okRows.length > 0 || !(job.key || res.unsure)
        sentNow += okRows.length
        // One statement for the whole batch: 100 round trips would eat the time limit.
        if (okRows.length) {
          await db.execute(sql`UPDATE deliveries SET status = 'sent', batch_key = NULL, error = NULL, updated_at = ${new Date().toISOString()}::timestamp, provider_id = v.pid
            FROM (VALUES ${sql.join(go.flatMap((r, i) => res.refused.has(i) ? [] : [sql`(${r.id}::int, ${res.ids[i]}::text)`]), sql`, `)}) AS v(id, pid) WHERE deliveries.id = v.id`)
        }
        for (const [i, message] of Array.from(res.refused)) {
          errors.add(message)
          // Refused for the sender or the text, they stay in line like a batch that was refused whole.
          const theirs = blamesAddress(message)
          await set([go[i].id], { status: 'failed', retryable: !theirs, error: oneLine(message, 300), ...(theirs || sure ? { batchKey: null } : {}) })
        }
        if (job.key && sure) await set(left.map(r => r.id), { status: 'skipped', batchKey: null, error: 'No longer on the list' })
        continue
      }
      if (res.kind === 'accepted') {
        // Resend already holds this key with other contents, so the first try did go out, to everyone in it.
        sentNow += job.rows.length
        await set(ids, { status: 'sent', batchKey: null, error: null })
        continue
      }
      errors.add(res.message)
      // A batch that was unknown before this run stays unknown, whatever today's refusal says. It keeps its key until Resend takes it or the key expires.
      const known = res.kind !== 'unknown' && !job.key
      // A refusal of the whole batch is about the sender or the text, not about these readers. Once that is fixed, the next run may ask again.
      await set(go.map(r => r.id), { status: 'failed', error: oneLine(res.message, 300), retryable: true, ...(known ? { batchKey: null } : {}) })
      if (res.kind === 'stop' || res.halt) halted = true
    }
  } finally {
    // The day's issue is as old as its first copy, not as its first try. (An email with no day prints this date, and a repeated request has to match.)
    const first = issue.issueDate && issue.status === 'failed' && !issue.recipientCount && sentNow > 0
    await db.update(sentEmails).set({ lockUntil: null, ...(first ? { sentAt: new Date() } : {}) }).where(eq(sentEmails.id, id))
  }
  const report = await summarise(id, { sentNow, errors: Array.from(errors) })
  return { ...report, news: tried || report.missed + report.unknown !== without, ...(stopped ? { stopped } : {}) }
}

/** False for issues from before `deliveries` existed. */
export async function hasRecord(id: number): Promise<boolean> {
  return (await db.select({ id: deliveries.id }).from(deliveries).where(eq(deliveries.sentEmailId, id)).limit(1)).length > 0
}

/** What the button for the rest of an issue says, on Today and in Sent (components/admin/Missed.tsx). */
export const restButton = (missed: number) => missed ? `"Hold to send to the ${missed} who missed it"` : '"Hold to ask again"'

/** Count what the rows say and store it on the issue. */
export async function summarise(id: number, run: { sentNow: number; errors: string[] }): Promise<Report> {
  const n = await deliveryCounts(id)
  // The run is over, so a batch that still says 'sending' is one a crash left behind, and nobody knows whether it arrived.
  const missed = n.queued + n.failed, unknown = n.unknown + n.sending
  const status = missed + unknown === 0 ? 'sent' : n.sent > 0 ? 'partial' : 'failed'
  // Taken off the site stays off the site, also when someone who missed it gets it later.
  await db.update(sentEmails).set({ status: sql`CASE WHEN ${sentEmails.status} = 'archived' THEN 'archived' ELSE ${status} END`, recipientCount: n.sent }).where(eq(sentEmails.id, id))
  return { id, status, sent: n.sent, sentNow: run.sentNow, missed, refused: n.refused, unknown, asking: n.asking, news: true, skipped: n.skipped, errors: run.errors }
}

/** Who has this issue at this moment, and who may: a batch on its way, or one nobody answered for. */
export async function whoHas(issue: SentEmail): Promise<{ have: number; maybe: number; left: number; /** Of those left, the ones whose address was refused. */ refused: number; running: boolean }> {
  const { rows: [n] } = await db.execute(sql`SELECT count(*) FILTER (WHERE status = 'sent')::int AS have, count(*) FILTER (WHERE status <> 'sent' AND batch_key IS NOT NULL)::int AS maybe,
    count(*) FILTER (WHERE status IN ('queued', 'failed') AND batch_key IS NULL)::int AS left, count(*) FILTER (WHERE status = 'failed' AND batch_key IS NULL AND NOT retryable)::int AS refused FROM deliveries WHERE sent_email_id = ${issue.id}`) as { rows: Record<string, unknown>[] }
  return { have: Number(n.have) || issue.recipientCount || 0, maybe: Number(n.maybe), left: Number(n.left), refused: Number(n.refused), running: !!issue.lockUntil && issue.lockUntil > new Date() }
}

/** A failed row that still has its key is a request nobody answered, so that reader may have it. `refused` is part of failed. `asking` is part of unknown and sending: the requests whose key still works. */
export async function deliveryCounts(id: number) {
  const { rows } = await db.execute(sql`
    SELECT CASE WHEN status = 'failed' AND batch_key IS NOT NULL THEN 'unknown' ELSE status END AS status, count(*)::int AS n, count(*) FILTER (WHERE retryable AND (batch_key IS NULL OR batch_at >= ${new Date(Date.now() - KEY_LIFE_MS).toISOString()}::timestamp))::int AS again
    FROM deliveries WHERE sent_email_id = ${id} GROUP BY 1`)
  const n = { queued: 0, sending: 0, sent: 0, failed: 0, skipped: 0, unknown: 0, refused: 0, asking: 0 }
  for (const r of rows as { status: 'failed' | 'unknown' | 'sending' | 'sent'; n: number; again: number }[]) {
    n[r.status] = Number(r.n)
    if (r.status === 'failed') n.refused = Number(r.n) - Number(r.again)
    if (r.status === 'unknown' || r.status === 'sending') n.asking += Number(r.again)
  }
  return n
}
const short = (n: Awaited<ReturnType<typeof deliveryCounts>>) => n.queued + n.sending + n.failed + n.unknown
