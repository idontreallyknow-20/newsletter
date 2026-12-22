// The one question the dashboard answers first: is the next issue going out?
// Works on what the API already says, so it can be tested without a database.
import { getIssueDate, isSendDay, runsLeft, sendWindow, torontoHour, weeklyDay, SEND_FROM_HOUR, type ScheduleSettings } from '@/lib/schedule'
import { addDays } from '@/lib/run'
import { clockText, localMinutes, sunriseMinutes } from '@/lib/sun'
import type { PreviewItem } from '@/app/api/preview/route'

/** When the AI writer starts, in minutes after midnight in Toronto. */
export const WRITER_STARTS = 2 * 60 + 41
/** By now the draft should be on GitHub. */
const WRITER_LATE = 3 * 60 + 45

export type State = 'out' | 'partial' | 'ready' | 'due' | 'late' | 'held' | 'skipped' | 'waiting' | 'missing' | 'found' | 'off' | 'rest'
export type Mark = 'done' | 'next' | 'late' | 'stopped'
export interface Stop { at: number; clock: string; label: string; mark: Mark }
export interface Latest { issueDate: string | null; status: string; sentAt: string | Date }
export interface Morning { date: string; tomorrow: boolean; state: State; title: string; line: string; stops: Stop[]; now: number | null; sunrise: number; missedToday: boolean }

export function minutesNow(now: Date): number {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', hourCycle: 'h23', hour: 'numeric', minute: 'numeric' }).formatToParts(now)
  const n = (t: string) => Number(p.find(x => x.type === t)?.value)
  return n('hour') * 60 + n('minute')
}

export function morning({ now, settings, items, latest }: { now: Date; settings: ScheduleSettings & { ai_drafts?: string }; items: PreviewItem[]; latest: Latest | null }): Morning {
  const today = getIssueDate(now), at = minutesNow(now)
  const wentOut = latest?.issueDate === today && latest.status !== 'failed' ? latest : null
  const sends = isSendDay(settings.schedule_frequency, today, weeklyDay(settings))
  const over = sendWindow(now) === 'too_late'
  // After noon nothing more happens today, so the page is about tomorrow.
  const tomorrow = over || (!sends && !wentOut)
  const date = tomorrow ? addDays(today, 1) : today
  const item = items.find(i => i.issueDate === date) ?? null
  const missedToday = over && sends && !wentOut
  // The last run of the morning is over, so nothing leaves without a press.
  const byHand = !tomorrow && !runsLeft(now)
  const day = tomorrow ? 'tomorrow' : 'this morning'

  // AI drafts only fill a morning nobody wrote. Without them, the preview job is the deadline worth naming.
  const ai = settings.ai_drafts !== 'false', deadline = ai ? WRITER_STARTS : previewAt(date), overdue = ai ? WRITER_LATE : previewAt(date) + 65

  let state: State, title: string, line: string
  if (wentOut && !tomorrow) {
    state = wentOut.status === 'sent' || wentOut.status === 'archived' ? 'out' : 'partial'
    title = state === 'out' ? 'It’s out' : 'Not everyone has it'
    line = state === 'out' ? `Sent at ${clockText(minutesNow(new Date(wentOut.sentAt)))}.` : byHand ? 'Some readers were missed, and the last run is over. Send to them now.' : 'Some readers were missed. The next run tries them again, or you can send to them now.'
  } else if (settings.autosend_enabled !== 'true' || settings.schedule_frequency === 'manual') {
    state = 'off'; title = 'Sending is off'; line = 'Nothing goes out on its own until you turn it on.'
  } else if (!isSendDay(settings.schedule_frequency, date, weeklyDay(settings))) {
    state = 'rest'; title = tomorrow ? 'No issue tomorrow' : 'No issue today'; line = 'It isn’t a send day on your schedule.'
  } else if (!item) {
    const late = !tomorrow && at >= overdue
    state = late ? 'missing' : 'waiting'
    title = late ? 'No issue yet' : 'Not written yet'
    line = late ? `${ai ? 'You didn’t write one and the AI draft never came.' : 'You haven’t written one.'} ${byHand ? 'The last run is over, so write it and press Send now to get it out today.' : 'Write it now, or nothing goes out this morning.'}`
      : ai ? `Write it and it goes out under your name. If you don’t, AI drafts one at 2:41 AM${tomorrow ? ' tomorrow' : ''} and it’s labelled that way.`
        : `Write it before ${clockText(previewAt(date))}${tomorrow ? ' tomorrow' : ''} to get a preview. Without one, nothing goes out.`
  } else if (item.skipped) {
    state = 'skipped'; title = 'Skipped'; line = `Nothing goes out ${day}. You can still change your mind.`
  } else if (item.source === 'github') {
    state = 'found'; title = 'Written, not picked up'; line = `The draft is on GitHub. ${byHand ? 'The last run is over, so pick it up and then send it yourself.' : `Pick it up to get your preview, and it goes out ${!tomorrow && at >= SEND_FROM_HOUR * 60 ? 'with the next run this morning' : `at 7:00 AM ${tomorrow ? 'tomorrow' : 'today'}`}.`}`
  } else if (byHand) {
    state = 'late'; title = 'It didn’t go out'; line = 'The last run of the morning is over, so it won’t leave on its own. Send it now, or leave it.'
  } else if (item.blocker) {
    state = 'held'; title = 'On hold'; line = item.blocker
  } else if (!tomorrow && at >= SEND_FROM_HOUR * 60) {
    state = 'due'; title = 'Going out now'; line = at < (SEND_FROM_HOUR + 1) * 60 ? 'The send runs some time between 7:00 and 8:00.' : `The first run didn’t send it. The next one comes before ${clockText(localMinutes(date, 840))}.`
  } else {
    state = 'ready'; title = 'Ready for 7:00'; line = `It goes out ${tomorrow ? 'tomorrow ' : ''}around 7:00 AM unless you stop it.`
  }

  const previewed = item?.previewSentAt ? minutesNow(new Date(item.previewSentAt)) : null
  const written = !!item || (!!wentOut && !tomorrow), stopped = state === 'skipped' || state === 'off' || state === 'rest'
  const stop = (minutes: number, label: string, done: boolean, lateAfter: number): Stop => ({
    at: minutes, clock: clockText(minutes).replace(/ [AP]M$/, ''), label,
    mark: done ? 'done' : stopped ? 'stopped' : !tomorrow && at > lateAfter ? 'late' : 'next',
  })
  return {
    date, tomorrow, state, title, line, missedToday,
    stops: [
      stop(deadline, 'Written', written, overdue),
      stop(previewAt(date), 'Preview to you', previewed !== null || (!!wentOut && !tomorrow), previewAt(date) + 65),
      stop(SEND_FROM_HOUR * 60, 'Out to readers', !!wentOut && !tomorrow, (SEND_FROM_HOUR + 1) * 60),
    ],
    now: tomorrow || torontoHour(now) >= 9 ? null : at,
    sunrise: sunriseMinutes(date),
  }
}

/** The preview job runs at 09:00 UTC, which is 4:00 in winter and 5:00 in summer. */
export const previewAt = (date: string) => localMinutes(date, 540)
