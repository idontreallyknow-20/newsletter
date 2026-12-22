// Everything about "when does the issue go out" lives here.
//
// The model: each calendar day in Toronto is one "issue date" (YYYY-MM-DD).
// Cron jobs ask "has today's step been done yet?" and the database answers.
// That makes the schedule immune to Vercel's imprecise Hobby cron timing and
// safe to trigger twice. The send also waits for 7:00 AM in Toronto, summer
// and winter, and gives up at noon.

export const NEWSLETTER_TZ = 'America/Toronto'

export type ScheduleFrequency = 'daily' | 'weekdays' | 'weekly' | 'manual'
export type SubscriberFrequency = 'weekly' | 'daily' | 'both'

export interface ScheduleSettings {
  schedule_frequency?: string
  schedule_day?: string     // '0'-'6', Sunday = 0. The weekly edition day.
  autosend_enabled?: string // 'true' | 'false'
  ai_drafts?: string        // 'false' when a morning nobody wrote stays empty
}

/** The weekday the weekly edition goes out (and weekly readers get an issue). Default Monday. */
export function weeklyDay(settings: ScheduleSettings): number {
  const n = parseInt(settings.schedule_day ?? '1', 10)
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : 1
}

/**
 * The day weekly readers actually get an issue. A Saturday or Sunday on a
 * weekdays schedule never comes, so the last send day of the week, Friday,
 * stands in. Otherwise they would never hear from us.
 */
export function weeklyReadersDay(settings: ScheduleSettings): number {
  const day = weeklyDay(settings)
  return normalizeFrequency(settings.schedule_frequency) === 'weekdays' && (day === 0 || day === 6) ? 5 : day
}

/** Calendar date (YYYY-MM-DD) for `now` in the newsletter's timezone. */
export function getIssueDate(now: Date = new Date(), tz: string = NEWSLETTER_TZ): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** 0 = Sunday ... 6 = Saturday, for a YYYY-MM-DD issue date. */
export function weekdayOf(issueDate: string): number {
  const [y, m, d] = issueDate.split('-').map(Number)
  // Use UTC noon so the weekday is unaffected by the host timezone.
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()
}

export function normalizeFrequency(value: string | undefined): ScheduleFrequency {
  if (value === 'daily' || value === 'weekdays' || value === 'weekly') return value
  return 'manual'
}

export function isSendDay(frequency: string | undefined, issueDate: string, day: number = 1): boolean {
  const f = normalizeFrequency(frequency)
  if (f === 'manual') return false
  if (f === 'daily') return true
  const wd = weekdayOf(issueDate)
  if (f === 'weekly') return wd === day
  return wd >= 1 && wd <= 5
}

/**
 * Which subscriber preferences receive today's issue.
 * Daily readers get every issue, whatever the schedule. Weekly readers get
 * only the one sent on their day. 'both' is a legacy value that means daily.
 */
export function recipientFrequenciesFor(settings: ScheduleSettings, issueDate: string): SubscriberFrequency[] {
  const f = normalizeFrequency(settings.schedule_frequency)
  return f === 'weekly' || f === 'manual' || weekdayOf(issueDate) === weeklyReadersDay(settings) ? ['daily', 'weekly', 'both'] : ['daily', 'both']
}

export type SendBlockReason =
  | 'autosend_off'
  | 'manual'
  | 'not_send_day'
  | 'no_draft'
  | 'no_preview'
  | 'skipped'
  | 'ai_off'
  | 'already_sent'
  | 'too_early'
  | 'too_late'

export type SendDecision = { ok: true } | { ok: false; reason: SendBlockReason }

export interface DraftState {
  bodyMarkdown?: string | null
  previewSentAt?: Date | null
  skippedAt?: Date | null
  writtenBy?: string | null
}

/**
 * Decide whether the send cron may send today's issue.
 * Reasons are ordered from "configuration" to "state" so the dashboard can
 * tell the owner the most useful thing first.
 */
export function evaluateSend(input: {
  settings: ScheduleSettings
  issueDate: string
  draft: DraftState | null | undefined
  alreadySent: boolean
  /** For a page that looks ahead: until that day's preview job is done, a missing preview is not a problem yet. */
  now?: Date
}): SendDecision {
  const { settings, issueDate, draft, alreadySent } = input
  if (settings.autosend_enabled !== 'true') return { ok: false, reason: 'autosend_off' }
  const f = normalizeFrequency(settings.schedule_frequency)
  if (f === 'manual') return { ok: false, reason: 'manual' }
  if (!isSendDay(f, issueDate, weeklyDay(settings))) return { ok: false, reason: 'not_send_day' }
  if (alreadySent) return { ok: false, reason: 'already_sent' }
  if (!draft?.bodyMarkdown?.trim()) return { ok: false, reason: 'no_draft' }
  if (draft.skippedAt) return { ok: false, reason: 'skipped' }
  // Switched off after the draft was made: "Nothing goes out" has to be true for that one too.
  if (settings.ai_drafts === 'false' && draft.writtenBy === 'ai') return { ok: false, reason: 'ai_off' }
  if (!draft.previewSentAt && (!input.now || previewJobOver(issueDate, input.now))) return { ok: false, reason: 'no_preview' }
  return { ok: true }
}

export const SEND_REASON_TEXT: Record<SendBlockReason, string> = {
  autosend_off: 'Automatic sending is switched off, so this doesn’t go out on its own.',
  manual: 'No mornings are picked in Schedule, so nothing goes out on its own.',
  not_send_day: 'It isn’t a send day on your schedule.',
  no_draft: "No draft exists for today's issue yet.",
  no_preview: 'The preview copy never reached you, so the send was held.',
  skipped: "You skipped today's issue.",
  ai_off: 'AI wrote this one, and AI drafts are switched off. Write your own, or switch them back on in Schedule.',
  already_sent: "Today's issue already went out.",
  too_early: 'Before 7:00 AM in Toronto. The next run sends it.',
  too_late: 'Past noon in Toronto, so today\'s issue was held rather than sent late.',
}

/** Vercel starts the preview job any time from 09:00 to 09:59 UTC, so from 10:00 a preview that isn't there is missing. */
export const previewJobOver = (issueDate: string, now: Date = new Date()): boolean => now.getTime() >= Date.parse(`${issueDate}T10:00:00Z`)

/** The send window in Toronto: from 7:00 up to, but not including, noon. */
export const SEND_FROM_HOUR = 7
export const SEND_UNTIL_HOUR = 12

export function torontoHour(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-CA', { timeZone: NEWSLETTER_TZ, hour: '2-digit', hourCycle: 'h23' }).format(now))
}

/**
 * Vercel's clock is UTC, so one fixed time is 7:00 in summer and 6:00 in
 * winter. The job runs at 11:00, 12:00 and 13:00 UTC instead, and this decides
 * which run counts. The later ones also pick up whatever an earlier one missed.
 */
export function sendWindow(now: Date = new Date()): 'open' | 'too_early' | 'too_late' {
  const hour = torontoHour(now)
  return hour < SEND_FROM_HOUR ? 'too_early' : hour >= SEND_UNTIL_HOUR ? 'too_late' : 'open'
}

/**
 * Can one of this morning's three runs still come? Vercel may start the last
 * one any time from 13:00 to 13:59 UTC, so from 14:00 nothing sends by itself.
 */
export function runsLeft(now: Date = new Date()): boolean {
  return now.getTime() < Date.parse(`${getIssueDate(now)}T14:00:00Z`)
}

/** The next send days, soonest first. Today counts while a run can still come. */
export function nextSendDays(settings: ScheduleSettings, now: Date = new Date(), count = 7): string[] {
  const days: string[] = [], [y, m, d] = getIssueDate(now).split('-').map(Number)
  for (let i = runsLeft(now) ? 0 : 1; days.length < count && i < 60; i++) {
    const date = new Date(Date.UTC(y, m - 1, d + i, 12)).toISOString().slice(0, 10)
    if (isSendDay(settings.schedule_frequency, date, weeklyDay(settings))) days.push(date)
  }
  return days
}

/** The day before a YYYY-MM-DD date. */
export function dayBefore(issueDate: string): string {
  const [y, m, d] = issueDate.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d - 1, 12)).toISOString().slice(0, 10)
}

/** Is a run still to come before the send window closes, after this one? The last starts at 13:00 UTC. */
export const anotherRun = (now: Date = new Date()): boolean => now.getTime() < Date.parse(`${getIssueDate(now)}T13:00:00Z`)

/**
 * Human label for the next scheduled send, e.g. "Tomorrow, about 7:00 AM Toronto".
 * `out` holds the days whose issue went out and `stopped` the ones you stopped:
 * neither can be next. `waiting` means today's issue is ready and a run may still take it.
 */
export function nextSendLabel(settings: ScheduleSettings, now: Date = new Date(), days: { out?: string[]; stopped?: string[]; waiting?: boolean } = {}): string {
  if (settings.autosend_enabled !== 'true') return 'Automatic sending is off'
  const f = normalizeFrequency(settings.schedule_frequency)
  if (f === 'manual') return 'Frequency is off'
  const today = getIssueDate(now)
  // Walk forward to the next send day. Two weeks, because a weekly issue may be out or stopped already.
  const [y, m, d] = today.split('-').map(Number)
  for (let i = 0; i < 15; i++) {
    const candidate = new Date(Date.UTC(y, m - 1, d + i, 12))
    const iso = candidate.toISOString().slice(0, 10)
    if (!isSendDay(f, iso, weeklyDay(settings)) || days.out?.includes(iso) || days.stopped?.includes(iso)) continue
    // Today's slot counts only if it's still before ~7 AM Toronto.
    if (i === 0) {
      if (torontoHour(now) >= SEND_FROM_HOUR) { if (days.waiting && runsLeft(now)) return 'Today, with the next run this morning'; continue }
      return 'Today, about 7:00 AM Toronto'
    }
    if (i === 1) return 'Tomorrow, about 7:00 AM Toronto'
    const weekday = candidate.toLocaleDateString('en-CA', { weekday: 'long', timeZone: 'UTC' })
    return `${weekday}${i > 7 ? ' of next week' : ''}, about 7:00 AM Toronto`
  }
  return 'No send scheduled'
}
