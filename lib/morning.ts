// The one question the dashboard answers first: is the next issue going out?
// Works on what the API already says, so it can be tested without a database.
import { getIssueDate, isSendDay, previewJobOver, runsLeft, sendWindow, torontoHour, weeklyDay, SEND_FROM_HOUR, type ScheduleSettings } from '@/lib/schedule'
import { addDays } from '@/lib/run'
import { clockText, localMinutes, sunriseMinutes } from '@/lib/sun'
import type { PreviewItem } from '@/app/api/preview/route'

/** When the AI writer starts, in minutes after midnight in Toronto. */
export const WRITER_STARTS = 2 * 60 + 41
/** By now the draft should be on GitHub. */
const WRITER_LATE = 3 * 60 + 45

export type State = 'out' | 'partial' | 'failed' | 'ready' | 'due' | 'late' | 'held' | 'skipped' | 'waiting' | 'missing' | 'found' | 'off' | 'rest'
export type Mark = 'done' | 'next' | 'late' | 'stopped'
export interface Stop { at: number; clock: string; label: string; mark: Mark }
/** Who doesn't have it: waiting for the next run, refused by the mail service, or in a request nobody answered. Of the last, `asking` can be asked about again. */
export interface Without { left: number; refused: number; maybe: number; asking: number }
export const without = (n: { queued: number; sending: number; failed: number; unknown: number; refused?: number; asking?: number }): Without =>
  ({ left: n.queued + n.failed - (n.refused ?? 0), refused: n.refused ?? 0, maybe: n.unknown + n.sending, asking: (n.asking ?? 0) + n.sending })
/** The day's own issue. What else was sent since says nothing about it. */
export interface Latest { issueDate: string | null; status: string; sentAt: string | Date | null; recipientCount?: number | null; /** Set while a run is on it. */ lockUntil?: string | Date | null; without?: Without }
export interface Morning { date: string; tomorrow: boolean; state: State; title: string; line: string; stops: Stop[]; now: number | null; sunrise: number; missedToday: boolean; /** No run is left this morning, so only a press sends anything. */ byHand: boolean }

export function minutesNow(now: Date): number {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Toronto', hourCycle: 'h23', hour: 'numeric', minute: 'numeric' }).formatToParts(now)
  const n = (t: string) => Number(p.find(x => x.type === t)?.value)
  return n('hour') * 60 + n('minute')
}

export function morning({ now, settings, items, latest }: { now: Date; settings: ScheduleSettings & { ai_drafts?: string }; items: PreviewItem[]; latest: Latest | null }): Morning {
  const today = getIssueDate(now), at = minutesNow(now)
  const own = latest?.issueDate === today ? latest : null
  const wentOut: Latest | null = own ? own.status !== 'failed' ? own : null : items.some(i => i.issueDate === today && i.sent) ? { issueDate: today, status: 'sent', sentAt: null } : null
  const sends = isSendDay(settings.schedule_frequency, today, weeklyDay(settings))
  const over = sendWindow(now) === 'too_late'
  // After noon nothing more happens today, so the page is about tomorrow.
  const failed = own?.status === 'failed'
  const tomorrow = over || (!sends && !wentOut && !failed)
  const date = tomorrow ? addDays(today, 1) : today
  const item = items.find(i => i.issueDate === date) ?? null
  const missedToday = over && !wentOut && (sends || failed)
  // The last run of the morning is over, so nothing leaves without a press.
  const byHand = !tomorrow && !runsLeft(now)
  // A run that died leaves "sending" behind, and its lock runs out.
  const running = wentOut?.status === 'sending' && !!wentOut.lockUntil && new Date(wentOut.lockUntil) > now
  const day = tomorrow ? 'tomorrow' : 'this morning'

  // AI drafts only fill a morning nobody wrote. Without them, the preview job is the deadline worth naming.
  const ai = settings.ai_drafts !== 'false', deadline = ai ? WRITER_STARTS : previewAt(date), overdue = ai ? WRITER_LATE : previewAt(date) + 65

  const { left = 1, refused = 0, maybe = 0, asking = 0 } = own?.without ?? {}, people = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'reader' : 'readers'}`
  const silent = `The mail service never answered, so ${people(maybe)} may have it already.`
  const unanswered = (next: boolean) => `${silent} ${!asking ? 'They aren’t sent it again.' : `${next ? 'The next run asks again' : 'You can ask again'}, and nobody gets it twice.`}`
  const removed = `The mail service refused ${refused === 1 ? 'one address, so it isn’t' : `${refused} addresses, so they aren’t`} tried again on ${refused === 1 ? 'its' : 'their'} own. Fix or remove ${refused === 1 ? 'it' : 'them'} in Readers.`

  let state: State, title: string, line: string
  if (wentOut && !tomorrow) {
    state = wentOut.status === 'sent' || wentOut.status === 'archived' ? 'out' : 'partial'
    const halted = state === 'partial' && !!item?.skipped, finished = state === 'partial' && !running && !left && refused + maybe > 0
    title = state === 'out' || (finished && !maybe) ? 'It’s out' : halted ? 'Stopped partway' : running ? 'Going out now' : 'Not everyone has it'
    line = state === 'out' ? `Sent ${wentOut.sentAt ? `at ${clockText(minutesNow(new Date(wentOut.sentAt)))}` : 'this morning'}.${wentOut.recipientCount === 0 ? ' Nobody was mailed: either nobody on the list gets this day’s issue, or they all have this text already.' : ''}` : finished && !maybe ? removed : finished && !halted ? `${unanswered(!byHand && settings.autosend_enabled === 'true')}${refused ? ` ${removed}` : ''}` : halted ? `${running ? 'One more batch may still arrive. After that, whoever' : 'Whoever'} doesn’t have it won’t get it on their own. You can still send it to them by hand.` : running ? 'Some readers don’t have it yet. This page refreshes on its own.' : byHand ? 'Some readers were missed, and the last run is over. Send to them now.' : 'Some readers were missed. The next run tries them again, or you can send to them now.'
  } else if (failed && !tomorrow && item && !item.skipped) {
    // "Switched off" or "no preview" also stops the next run, and the blocker says so.
    const next = !byHand && !item.blocker
    state = 'failed'; title = maybe ? 'It may be out' : 'It didn’t send'
    line = maybe ? unanswered(next) : !left && refused ? removed : `No reader is confirmed to have it. ${next ? `The next run tries again before ${clockText(localMinutes(date, 840))}, or you can send it now.` : byHand ? 'The last run of the morning is over, so send it yourself once the cause is fixed.' : `${item.blocker} You can still send it yourself.`}`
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
    state = 'skipped'; title = maybe && !tomorrow ? 'Stopped' : 'Skipped'; line = maybe && !tomorrow ? `${silent} Nothing more goes out on its own.` : byHand ? 'You stopped it, and the last run of the morning is over.' : `Nothing goes out ${day}. You can still change your mind.`
  } else if (item.source === 'github') {
    state = 'found'; title = 'Written, not picked up'; line = `The draft is on GitHub. ${byHand ? 'The last run is over, so pick it up and then send it yourself.' : `Pick it up to get your preview, and it goes out ${!tomorrow && at >= SEND_FROM_HOUR * 60 ? 'with the next run this morning' : `at 7:00 AM ${tomorrow ? 'tomorrow' : 'today'}`}.`}`
  } else if (byHand) {
    state = 'late'; title = 'It didn’t go out'; line = 'The last run of the morning is over, so it won’t leave on its own. Send it now, or leave it.'
  } else if (item.blocker) {
    state = 'held'; title = 'On hold'; line = item.blocker
  } else if (!tomorrow && at >= SEND_FROM_HOUR * 60) {
    state = 'due'; title = 'Going out now'; line = at < (SEND_FROM_HOUR + 1) * 60 ? 'The send runs some time between 7:00 and 8:00.' : `The first run didn’t send it. The next one comes before ${clockText(localMinutes(date, 840))}.`
  } else {
    state = 'ready'; title = 'Ready for 7:00'; line = item.previewSentAt || previewJobOver(date, now) ? `It goes out ${tomorrow ? 'tomorrow ' : ''}around 7:00 AM unless you stop it.`
      : `Your preview comes around ${clockText(previewAt(date))}${tomorrow ? ' tomorrow' : ''}, and it goes out around 7:00 AM unless you stop it.`
  }

  const previewed = item?.previewSentAt ? minutesNow(new Date(item.previewSentAt)) : null
  const written = !!item || (!!wentOut && !tomorrow), stopped = state === 'skipped' || state === 'off' || state === 'rest'
  const stop = (minutes: number, label: string, done: boolean, lateAfter: number): Stop => ({
    at: minutes, clock: clockText(minutes).replace(/ [AP]M$/, ''), label,
    mark: done ? 'done' : stopped ? 'stopped' : !tomorrow && at > lateAfter ? 'late' : 'next',
  })
  return {
    date, tomorrow, state, title, line, missedToday, byHand,
    stops: [
      // Without AI drafts both happen at the same time, so they are one stop.
      ...(ai ? [stop(deadline, 'Written', written, overdue)] : []),
      stop(previewAt(date), ai || written ? 'Preview to you' : 'Written, for a preview', previewed !== null || (!!wentOut && !tomorrow), previewAt(date) + 65),
      stop(SEND_FROM_HOUR * 60, 'Out to readers', !!wentOut && !tomorrow, failed ? 0 : (SEND_FROM_HOUR + 1) * 60),
    ],
    now: tomorrow || torontoHour(now) >= 9 ? null : at,
    sunrise: sunriseMinutes(date),
  }
}

/** The preview job runs at 09:00 UTC, which is 4:00 in winter and 5:00 in summer. */
export const previewAt = (date: string) => localMinutes(date, 540)
