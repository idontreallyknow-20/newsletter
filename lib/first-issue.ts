// What the page after the confirm button knows: which morning the next issue is
// due for this reader, and the last one that went out.
import { dailyIssues, type DailyIssue } from '@/lib/archive'
import { torontoDate } from '@/lib/copy'
import { loadSettings } from '@/lib/cron'
import { due } from '@/lib/run'
import { isSendDay, recipientFrequenciesFor, torontoHour, weeklyDay, type ScheduleSettings } from '@/lib/schedule'

/** The date of the next issue this reader gets, by the same rules as the send. Null when nothing goes out on its own, because then nobody can name a day. */
export function nextFor(settings: ScheduleSettings, weekly: boolean, sent: string[], now = new Date()): string | null {
  if (settings.autosend_enabled !== 'true') return null
  return due(sent, torontoDate(now), torontoHour(now), date => isSendDay(settings.schedule_frequency, date, weeklyDay(settings)) && (!weekly || recipientFrequenciesFor(settings, date).includes('weekly'))).next || null
}

/** The answer to a press never waits long for its pictures, and never fails because of them. */
export async function soon<T>(work: () => Promise<T>, otherwise: T, ms = 1500): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try { return await Promise.race([work(), new Promise<T>(r => { timer = setTimeout(() => r(otherwise), ms) })]) } catch { return otherwise } finally { clearTimeout(timer) }
}

/** Everything sent so far, and the next date for a daily or a weekly reader. */
export async function press(): Promise<{ issues: DailyIssue[]; next(weekly: boolean): string | null }> {
  const [settings, issues] = await Promise.all([soon<ScheduleSettings>(loadSettings, {}), soon<DailyIssue[]>(dailyIssues, [])])
  return { issues, next: weekly => nextFor(settings, weekly, issues.map(i => i.date)) }
}
