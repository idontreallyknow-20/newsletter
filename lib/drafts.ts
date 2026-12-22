// Every way a draft gets into the database. Two promises live here:
//  - what the owner saved by hand is never written over by anything automatic,
//  - and never by another tab or phone without the owner being asked.
// Both are checked inside the UPDATE itself, so a save that lands while an
// import is waiting on GitHub still wins.
import { and, desc, eq, gte, isNotNull, isNull, ne, or, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { sameStory, type Writer } from '@/lib/byline'
import { drafts, sentEmails, type Draft, type SentEmail } from '@/lib/schema'
import { getIssueDate, nextSendDays, type ScheduleSettings } from '@/lib/schedule'

export type Language = 'en' | 'zh'
export interface Words { subject: string | null; previewText: string | null; bodyMarkdown: string | null }

/** The draft for a day. If an old database holds two, the owner's own comes first, then the newest. */
export async function draftFor(issueDate: string, language: Language): Promise<Draft | null> {
  const [row] = await db.select().from(drafts).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, language)))
    .orderBy(sql`(${drafts.bodyMarkdown} IS NOT NULL) DESC`, sql`(${drafts.writtenBy} = 'owner') DESC NULLS LAST`, desc(drafts.updatedAt)).limit(1)
  return row ?? null
}

/** Saved by the owner, changed by the owner, or from before anyone kept track. Nothing automatic may replace it. */
export const kept = (d: Pick<Draft, 'bodyMarkdown' | 'writtenBy' | 'editedAt'> | null | undefined): boolean => !!d?.bodyMarkdown && (d.writtenBy !== 'ai' || !!d.editedAt)
const free = or(isNull(drafts.bodyMarkdown), and(eq(drafts.writtenBy, 'ai'), isNull(drafts.editedAt)))

/** A day whose issue is already with readers, whole or in part. */
export async function sentOn(issueDate: string): Promise<SentEmail | null> {
  const [row] = await db.select().from(sentEmails).where(and(eq(sentEmails.issueDate, issueDate), ne(sentEmails.status, 'failed'))).limit(1)
  return row ?? null
}

/** The next mornings an issue can still go out on, soonest first. A day whose issue is out is not one. */
export async function openDays(s: ScheduleSettings, now = new Date(), count = 7): Promise<string[]> {
  const days = nextSendDays(s, now, count + 1)
  if (!days.length) return []
  const out = new Set((await db.select({ d: sentEmails.issueDate }).from(sentEmails).where(and(gte(sentEmails.issueDate, days[0]), ne(sentEmails.status, 'failed')))).map(r => r.d))
  return days.filter(d => !out.has(d)).slice(0, count)
}

/** The next morning with nothing of the owner's on it yet. */
export async function nextFreeDay(s: ScheduleSettings, language: Language): Promise<string | null> {
  for (const day of await openDays(s, new Date(), 14)) if (!kept(await draftFor(day, language))) return day
  return null
}

export type Refusal = 'gone' | 'changed' | 'taken' | 'day_sent' | 'day_past'
export interface Refused { ok: false; code: Refusal; error: string; there?: Draft }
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
}

const same = (a: Date, b: Date) => a.getTime() === b.getTime()
const refuse = (code: Refusal, error: string, there?: Draft): Refused => ({ ok: false, code, error, there })

/**
 * Save from the dashboard. A day has one draft per language. Saving on top of
 * something this page never showed is refused, unless it is an AI draft nobody
 * has touched, which is there to be replaced.
 */
export async function saveDraft(o: Save): Promise<Saved | Refused> {
  const { language, words } = o
  const opened = o.id ? (await db.select().from(drafts).where(eq(drafts.id, o.id)).limit(1))[0] : null
  if (o.id && !opened) return refuse('gone', 'That draft was deleted. Save it again as a new one.')
  const issueDate = opened?.issueDate ?? o.issueDate ?? null
  if (issueDate) {
    if (await sentOn(issueDate)) return refuse('day_sent', 'The issue for that day already went out.')
    if (issueDate < getIssueDate()) return refuse('day_past', 'That morning is over, so nothing goes out for it.')
  }

  const there = issueDate ? await draftFor(issueDate, language) : null
  const row = there ?? opened
  if (!row) {
    const [made] = await db.insert(drafts).values({ ...words, language, issueDate, writtenBy: o.writtenBy ?? 'owner', editedAt: new Date(), updatedAt: new Date(), madeFor: await english(language, issueDate) })
      .onConflictDoNothing().returning()
    // Nothing came back: another tab saved this day a moment ago.
    if (!made) return refuse('taken', 'There’s already a draft for that day.', (await draftFor(issueDate!, language)) ?? undefined)
    return { ok: true, row: made, created: true, unskipped: false }
  }

  if (row.bodyMarkdown && !o.replace) {
    const mine = opened?.id === row.id
    if (o.base ? !same(o.base, row.updatedAt) : !mine && kept(row)) {
      return mine ? refuse('changed', 'This draft changed after you opened it.', row) : refuse('taken', 'There’s already a draft for that day.', row)
    }
  }

  const by = o.writtenBy ?? row.writtenBy
  const newStory = !!row.bodyMarkdown && !sameStory(row.bodyMarkdown, words.bodyMarkdown ?? '')
  const unskipped = language === 'en' && !!row.skippedAt && by === 'owner' && !!words.bodyMarkdown
  // The Chinese edition remembers which text it was made for, from the moment that text changes.
  if (language === 'en' && issueDate && newStory) await rememberFor(issueDate, row.bodyMarkdown!)
  const [saved] = await db.update(drafts).set({
    ...words, issueDate, writtenBy: by, editedAt: new Date(), updatedAt: new Date(), usedAt: null,
    // The preview you had was of another story, so it cannot be what lets this one out.
    ...(newStory ? { previewSentAt: null } : {}), ...(unskipped ? { skippedAt: null } : {}),
    ...(language === 'zh' ? { madeFor: await english('zh', issueDate) } : {}),
  }).where(and(eq(drafts.id, row.id), sql`date_trunc('milliseconds', ${drafts.updatedAt}) = ${row.updatedAt.toISOString()}::timestamp`)).returning()
  if (!saved) return refuse('changed', 'This draft changed while you were saving.', (await db.select().from(drafts).where(eq(drafts.id, row.id)).limit(1))[0])
  // The loose one that was given this day now lives on that day's draft.
  if (opened && opened.id !== row.id) await db.update(drafts).set({ usedAt: new Date() }).where(eq(drafts.id, opened.id))
  return { ok: true, row: saved, created: false, unskipped }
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
  const updated = await db.update(drafts).set(values).where(and(eq(drafts.issueDate, issueDate), eq(drafts.language, language), free, guard)).returning({ id: drafts.id })
  if (updated.length) return true
  if (await draftFor(issueDate, language)) return false
  return (await db.insert(drafts).values({ ...values, language, issueDate }).onConflictDoNothing().returning({ id: drafts.id })).length > 0
}

/** An AI draft for a day, from GitHub or straight from the model. Returns false when the owner's own is there, and changes nothing. */
export async function placeAiDraft(issueDate: string, en: Words, zh: Words | null, extra: Partial<Draft> = {}): Promise<boolean> {
  const before = await draftFor(issueDate, 'en')
  // Chinese written by the owner goes with the story that is there now, so that story stays.
  const alone = sql`NOT EXISTS (SELECT 1 FROM drafts z WHERE z.issue_date = ${issueDate} AND z.language = 'zh' AND z.written_by = 'owner' AND z.body_markdown IS NOT NULL AND drafts.body_markdown IS NOT NULL)`
  if (!await place(issueDate, 'en', en, { previewSentAt: null, ...extra }, alone)) return false
  if (zh) await placeAiChinese(issueDate, zh, en.bodyMarkdown)
  else if (before?.bodyMarkdown) await rememberFor(issueDate, before.bodyMarkdown)
  return true
}

export const placeAiChinese = (issueDate: string, zh: Words, enBody: string | null) => place(issueDate, 'zh', zh, { madeFor: enBody, skippedAt: null })

/** Both editions of a day went out. */
export const markUsed = (issueDate: string) => db.update(drafts).set({ usedAt: new Date() }).where(and(eq(drafts.issueDate, issueDate), isNotNull(drafts.bodyMarkdown)))
