// Every way a draft gets into the database. Two promises live here:
//  - what the owner saved by hand is never written over by anything automatic,
//  - and never by another tab or phone without the owner being asked.
// Both are checked inside the UPDATE itself, so a save that lands while an
// import is waiting on GitHub still wins.
import { and, desc, eq, gte, isNull, ne, not, or, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { hasText, sameStory, type Writer } from '@/lib/byline'
import { drafts, sentEmails, type Draft, type SentEmail } from '@/lib/schema'
import { getIssueDate, NEWSLETTER_TZ, nextSendDays, type ScheduleSettings } from '@/lib/schedule'
import { closeDead, findIssue, whoHas } from '@/lib/send-issue'
import { mayBeOut } from '@/lib/site-copy'

export type Language = 'en' | 'zh'
export interface Words { subject: string | null; previewText: string | null; bodyMarkdown: string | null }

/** A blank body is no text, in every query as in hasText(). */
export const written = (column: SQL | AnyColumn) => sql`btrim(COALESCE(${column}, ''), E' \\n\\r\\t') <> ''`

/**
 * The draft for a day. If an old database holds two, the owner's own comes
 * first, then the newest. The old version put a stop on either one of them, so
 * a stop on any English draft stops the day.
 */
export async function draftFor(issueDate: string, language: Language): Promise<Draft | null> {
  const rows = await db.select().from(drafts).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, language)))
    .orderBy(sql`${written(drafts.bodyMarkdown)} DESC`, sql`(${drafts.writtenBy} = 'owner') DESC NULLS LAST`, desc(drafts.updatedAt))
  if (!rows.length) return null
  return { ...rows[0], skippedAt: rows[0].skippedAt ?? rows.find(r => r.skippedAt)?.skippedAt ?? null }
}

/** Stop a day, or put it back on. Every English draft it has, so no old double keeps the other answer. */
export const setStopped = (issueDate: string, stopped: boolean) =>
  db.update(drafts).set({ skippedAt: stopped ? new Date() : null }).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, 'en'))).returning({ id: drafts.id })

/** Saved by the owner, changed by the owner, or from before anyone kept track. Nothing automatic may replace it. */
export const kept = (d: Pick<Draft, 'bodyMarkdown' | 'writtenBy' | 'editedAt'> | null | undefined): boolean => !!d && hasText(d.bodyMarkdown) && (d.writtenBy !== 'ai' || !!d.editedAt)
const free = or(not(written(drafts.bodyMarkdown)), and(eq(drafts.writtenBy, 'ai'), isNull(drafts.editedAt)))

/** A day whose issue is with readers, whole or in part, or may be: a failed one that is here got no answer about some of them. */
export async function sentOn(issueDate: string): Promise<SentEmail | null> {
  const row = await findIssue({ issueDate })
  return row?.status === 'failed' && !(await whoHas(row)).maybe ? null : row
}

/** The next mornings an issue can still go out on, soonest first. A day whose issue is out is not one. */
export async function openDays(s: ScheduleSettings, now = new Date(), count = 7): Promise<string[]> {
  const days = nextSendDays(s, now, count + 1)
  if (!days.length) return []
  await closeDead()
  const out = new Set((await db.select({ d: sentEmails.issueDate }).from(sentEmails).where(and(gte(sentEmails.issueDate, days[0]), or(ne(sentEmails.status, 'failed'), mayBeOut)))).map(r => r.d))
  return days.filter(d => !out.has(d)).slice(0, count)
}

/** The next morning with nothing of the owner's on it yet. */
export async function nextFreeDay(s: ScheduleSettings, language: Language): Promise<string | null> {
  for (const day of await openDays(s, new Date(), 14)) if (!kept(await draftFor(day, language))) return day
  return null
}

/** `at` is also how the owner's yes to a second send says which one they were told about. `readers` is null for a send from before that was kept. */
export interface Before { at: Date; readers: number | null; running: boolean }
const WEEK_MS = 7 * 86_400_000
/**
 * The last time a draft with no day went out: sent by hand, or as an issue of the last week that tells the same story,
 * because a corrected copy of that one is a second mail to the same people. Null when nobody has it, or might.
 */
export async function sentBefore(d: Pick<Draft, 'issueDate' | 'sentId' | 'usedAt' | 'bodyMarkdown'>): Promise<Before | null> {
  if (d.issueDate) return null
  await closeDead()
  const recent = hasText(d.bodyMarkdown) ? await db.select().from(sentEmails).where(gte(sentEmails.sentAt, new Date(Date.now() - WEEK_MS))).orderBy(desc(sentEmails.sentAt)) : []
  const alike = recent.filter(e => e.id === d.sentId || [e.bodyMarkdown, e.bodyMarkdownZh].some(text => hasText(text) && sameStory(text, d.bodyMarkdown!)))
  const own = d.sentId && !alike.some(e => e.id === d.sentId) ? await findIssue({ id: d.sentId }) : null
  for (const issue of own ? [...alike, own] : alike) {
    const { have, maybe, running } = await whoHas(issue), starting = issue.status === 'sending' && !have && !maybe
    // One an older version began and never finished says 'sending' for good, and nobody knows who has it.
    if (have || maybe || running || starting) return { at: issue.sentAt, readers: have + maybe || null, running: running || (starting && Date.now() - issue.sentAt.getTime() < 120_000) }
  }
  return d.usedAt && { at: d.usedAt, readers: null, running: false }
}
export const wentOut = ({ at, readers }: Before) => `This one already went out${readers === null ? '' : ` to ${readers} ${readers === 1 ? 'reader' : 'readers'}`} on ${new Intl.DateTimeFormat('en-CA', { timeZone: NEWSLETTER_TZ, month: 'long', day: 'numeric' }).format(at)}.`
/** The owner's yes counts for the send they were told about, not for one that came after it. */
export const knows = (again: unknown, { at }: Before) => typeof again === 'string' && Date.parse(again) === at.getTime()

export type Refusal = 'gone' | 'changed' | 'taken' | 'day_sent' | 'day_past' | 'no_text' | 'went_out'
export interface Refused { ok: false; code: Refusal; error: string; there?: Draft; before?: Before }
export interface Saved { ok: true; row: Draft; created: boolean; /** The day had been stopped, and this save put it back on. */ unskipped: boolean }

export interface Save {
  id?: number | null
  language: Language
  issueDate?: string | null
  words: Words
  /** Undefined leaves what is on record. */
  writtenBy?: Writer
  /** updatedAt of the version this was typed on. */
  base?: Date | null
  /** The owner was asked, and said to write over what is there. */
  replace?: boolean
  /** It went out already, and the owner gives it a day knowing that (see Before). */
  again?: unknown
  /** Send now comes right after this save, which is the one thing a morning that is over is still good for. */
  sending?: boolean
}

/** Is this what is saved there already, word for word? */
const identical = (row: Draft, { words, writtenBy }: Save) => (row.subject ?? '') === (words.subject ?? '') && (row.previewText ?? '') === (words.previewText ?? '')
  && (row.bodyMarkdown ?? '').trim() === (words.bodyMarkdown ?? '').trim() && (writtenBy === undefined || row.writtenBy === writtenBy)

const same = (a: Date, b: Date) => a.getTime() === b.getTime()
const refuse = (code: Refusal, error: string, there?: Draft): Refused => ({ ok: false, code, error, there })

/**
 * Save from the dashboard. A day has one draft per language. Saving on top of
 * something this page never showed is refused, unless it is an AI draft nobody
 * has touched, which is there to be replaced. Saving what is there already is
 * a success: the answer to the first try was lost, or two tabs hold one text.
 */
export async function saveDraft(o: Save): Promise<Saved | Refused> {
  const { language, words } = o
  const opened = o.id ? (await db.select().from(drafts).where(eq(drafts.id, o.id)).limit(1))[0] : null
  if (o.id && !opened) return refuse('gone', 'That draft was deleted. Save it again as a new one.')
  const issueDate = opened?.issueDate ?? o.issueDate ?? null
  const there = issueDate ? await draftFor(issueDate, language) : null
  if (issueDate) {
    if (there && hasText(there.bodyMarkdown) && identical(there, o) && (issueDate < getIssueDate() || await sentOn(issueDate))) return { ok: true, row: there, created: false, unskipped: false }
    const out = await sentOn(issueDate)
    if (out) return refuse('day_sent', out.status === 'failed' ? 'Some readers may have the issue for that day already, so what they were mailed can’t change.' : 'The issue for that day already went out.')
    if (issueDate < getIssueDate() && !(o.sending && opened?.issueDate)) return refuse('day_past', 'That morning is over, so nothing goes out for it.')
    // A new text for a day is asked about too, unless it is there already and only the answer got lost.
    const before = !opened?.issueDate && !(there && identical(there, o)) ? await sentBefore({ sentId: null, usedAt: null, ...opened, issueDate: null, bodyMarkdown: words.bodyMarkdown }) : null
    if (before && !knows(o.again, before)) return { ...refuse('went_out', `${wentOut(before)} On a day of its own it goes out again.`), before }
  }

  if (opened?.usedAt && !issueDate && identical(opened, o)) return { ok: true, row: opened, created: false, unskipped: false } // sent, and still the same
  const row = there ?? opened ?? (issueDate ? null : await loose(o))
  if (!row) {
    const [made] = await db.insert(drafts).values({ ...words, language, issueDate, writtenBy: o.writtenBy ?? 'owner', editedAt: new Date(), updatedAt: new Date(), madeFor: await english(language, issueDate) })
      .onConflictDoNothing().returning()
    // Nothing came back: another tab saved this day a moment ago.
    if (!made) return refuse('taken', 'There’s already a draft for that day.', (await draftFor(issueDate!, language)) ?? undefined)
    return { ok: true, row: made, created: true, unskipped: false }
  }

  // A subject on its own is not an issue, and the AI draft it would push out is the one that goes out if nothing else does.
  if (!hasText(words.bodyMarkdown) && hasText(row.bodyMarkdown) && (row.writtenBy === 'ai' || opened?.id !== row.id)) return refuse('no_text', 'Write the text first. A subject on its own can’t replace the draft that’s there.', row)

  if (hasText(row.bodyMarkdown) && !o.replace && !identical(row, o)) {
    const mine = opened?.id === row.id
    if (o.base ? !same(o.base, row.updatedAt) : !mine && kept(row)) {
      return mine ? refuse('changed', 'This draft changed after you opened it.', row) : refuse('taken', 'There’s already a draft for that day.', row)
    }
  }

  const by = o.writtenBy ?? row.writtenBy
  const newStory = hasText(row.bodyMarkdown) && !sameStory(row.bodyMarkdown, words.bodyMarkdown ?? '')
  const unskipped = language === 'en' && !!row.skippedAt && by === 'owner' && hasText(words.bodyMarkdown)
  // The Chinese edition remembers which text it was made for, from the moment that text changes.
  if (language === 'en' && issueDate && newStory) await rememberFor(issueDate, row.bodyMarkdown!)
  const [saved] = await db.update(drafts).set({
    ...words, issueDate, writtenBy: by, editedAt: new Date(), updatedAt: new Date(),
    // An edit doesn't take back a send. A day is a new one, and the owner said yes to that above.
    ...(issueDate ? { usedAt: null } : {}),
    // The preview you had was of another story, so it cannot be what lets this one out.
    ...(newStory ? { previewSentAt: null } : {}), ...(unskipped ? { skippedAt: null } : {}),
    ...(language === 'zh' ? { madeFor: await english('zh', issueDate) } : {}),
  }).where(and(eq(drafts.id, row.id), sql`date_trunc('milliseconds', ${drafts.updatedAt}) = ${row.updatedAt.toISOString()}::timestamp`)).returning()
  if (!saved) return refuse('changed', 'This draft changed while you were saving.', (await db.select().from(drafts).where(eq(drafts.id, row.id)).limit(1))[0])
  if (unskipped) await setStopped(issueDate!, false)
  // The loose one that was given this day now lives on that day's draft. What was there takes its place, so nothing is lost
  // and nothing is called sent that wasn't.
  if (opened && opened.id !== row.id) {
    if (hasText(row.bodyMarkdown)) await db.update(drafts).set({ subject: row.subject, previewText: row.previewText, bodyMarkdown: row.bodyMarkdown, writtenBy: row.writtenBy, updatedAt: new Date(), usedAt: null, sentId: null }).where(eq(drafts.id, opened.id))
    else await db.delete(drafts).where(eq(drafts.id, opened.id))
  }
  return { ok: true, row: saved, created: false, unskipped }
}

/** A draft with no day that holds exactly these words and hasn't been sent: the save whose answer was lost. */
async function loose(o: Save): Promise<Draft | null> {
  if (!hasText(o.words.bodyMarkdown)) return null
  const rows = await db.select().from(drafts).where(and(isNull(drafts.issueDate), eq(drafts.language, o.language), isNull(drafts.usedAt), eq(drafts.bodyMarkdown, o.words.bodyMarkdown)))
  return rows.find(r => identical(r, o)) ?? null
}

/** The English text a Chinese draft saved now goes with. */
async function english(language: Language, issueDate: string | null): Promise<string | null> {
  return language === 'zh' && issueDate ? (await draftFor(issueDate, 'en'))?.bodyMarkdown ?? null : null
}
const rememberFor = (issueDate: string, body: string) =>
  db.update(drafts).set({ madeFor: body }).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, 'zh'), isNull(drafts.madeFor)))

/** Put an automatic draft in place, only where nothing of the owner's is. False when it was left out. */
async function place(issueDate: string, language: Language, words: Words, extra: Partial<Draft>, guard?: ReturnType<typeof sql>): Promise<boolean> {
  const values = { ...words, ...extra, writtenBy: 'ai', updatedAt: new Date() }
  const before = await draftFor(issueDate, language)
  const updated = await db.update(drafts).set(values).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, language), free, guard)).returning({ id: drafts.id })
  if (updated.length) {
    // The owner had a headline there and no text. It isn't an issue, but it's theirs, so it stays as a draft with no day.
    if (before && !hasText(before.bodyMarkdown) && before.writtenBy === 'owner' && (before.subject?.trim() || before.previewText?.trim())) {
      await db.insert(drafts).values({ subject: before.subject, previewText: before.previewText, bodyMarkdown: before.bodyMarkdown, language, writtenBy: 'owner', editedAt: before.editedAt })
    }
    return true
  }
  if (await draftFor(issueDate, language)) return false
  return (await db.insert(drafts).values({ ...values, language, issueDate }).onConflictDoNothing().returning({ id: drafts.id })).length > 0
}

/** An AI draft for a day, from GitHub or straight from the model. Returns false when the owner's own is there, and changes nothing. */
export async function placeAiDraft(issueDate: string, en: Words, zh: Words | null, extra: Partial<Draft> = {}): Promise<boolean> {
  const before = await draftFor(issueDate, 'en')
  // Chinese written by the owner goes with the story that is there now, so that story stays.
  const alone = sql`NOT EXISTS (SELECT 1 FROM drafts z WHERE z.issue_date = ${issueDate} AND z.language = 'zh' AND z.written_by = 'owner' AND ${written(sql`z.body_markdown`)} AND ${written(sql`drafts.body_markdown`)})`
  if (!await place(issueDate, 'en', en, { previewSentAt: null, ...extra }, alone)) return false
  if (zh) await placeAiChinese(issueDate, zh, en.bodyMarkdown)
  else if (before && hasText(before.bodyMarkdown)) await rememberFor(issueDate, before.bodyMarkdown)
  return true
}

export const placeAiChinese = (issueDate: string, zh: Words, enBody: string | null) => place(issueDate, 'zh', zh, { madeFor: enBody, skippedAt: null })

/** Both editions of a day went out. */
export const markUsed = (issueDate: string) => db.update(drafts).set({ usedAt: new Date() }).where(and(eq(drafts.issueDate, issueDate), written(drafts.bodyMarkdown)))
