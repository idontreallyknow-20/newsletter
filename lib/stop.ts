// Stopping a day, from the link in the preview or from the dashboard. Both do
// the same and say the same. Before anyone has the issue, nobody gets it. After
// that a stop leaves out whoever is still waiting, and says how many are not.
import { and, count, eq } from 'drizzle-orm'
import { onTheList } from '@/lib/address'
import { db } from '@/lib/db'
import { setStopped } from '@/lib/drafts'
import { formatIssueDate } from '@/lib/email-template'
import { addDays } from '@/lib/run'
import { isSendDay, normalizeFrequency, recipientFrequenciesFor, weeklyDay } from '@/lib/schedule'
import { drafts, subscribers, type SentEmail } from '@/lib/schema'
import { findIssue, whoHas } from '@/lib/send-issue'

const people = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'reader' : 'readers'}`

export interface Progress { /** Everyone has it, or it was taken off the site: nothing is left to stop. */ over: boolean; /** Some have it, or may. */ begun: boolean; text: string }

/** How far the day's issue is, in words that stay true whether the owner stops it or not. */
export async function progress(issue: SentEmail | null): Promise<Progress> {
  if (!issue) return { over: false, begun: false, text: '' }
  if (issue.status === 'sent' || issue.status === 'archived') return { over: true, begun: true, text: '' }
  const { have, maybe, left, running } = await whoHas(issue)
  if (!have && !maybe && !running) return { over: false, begun: false, text: '' }
  return { over: false, begun: true, text: [
    have ? `${people(have)} already ${have === 1 ? 'has' : 'have'} it.` : 'Nobody is known to have it yet.',
    maybe ? `${people(maybe)} may have it.` : '', left ? `${people(left)} ${have ? left === 1 ? 'doesn’t' : 'don’t' : left === 1 ? 'is waiting' : 'are waiting'}.` : '',
    running ? 'It’s going out right now, so one more batch may still arrive.' : '',
  ].filter(Boolean).join(' ') }
}

/** Stop a day. Null when its issue is out already. The answer says what that means for the readers. */
export async function stopDay(s: Record<string, string>, issueDate: string): Promise<{ begun: boolean; text: string; /** What it means for weekly readers, or ''. */ note: string } | null> {
  if ((await progress(await findIssue({ issueDate }))).over) return null
  // A day can be stopped before anything is written for it: a row with no text holds the stop.
  if (!(await setStopped(issueDate, true)).length) await db.insert(drafts).values({ language: 'en', issueDate, skippedAt: new Date(), subject: null, bodyMarkdown: null })
  // Counted after the stop is in place, so the numbers are not from before it.
  const { over, begun, text } = await progress(await findIssue({ issueDate }))
  if (over) return null
  if (begun) return { begun, text: `${text} Nothing more goes out on its own.`, note: '' }
  const note = await weekly(s, issueDate)
  return { begun, text: `Nobody gets this issue.${note && ` ${note}`}`, note }
}

/** Weekly readers get the issue of one day only. No other morning's issue makes up for that one. */
async function weekly(s: Record<string, string>, issueDate: string): Promise<string> {
  const f = normalizeFrequency(s.schedule_frequency)
  if (s.autosend_enabled !== 'true' || !isSendDay(f, issueDate, weeklyDay(s)) || !recipientFrequenciesFor(s, issueDate).includes('weekly')) return ''
  const next = formatIssueDate(addDays(issueDate, 7))
  if (f === 'weekly') return `It was the week’s only one, so the next goes out ${next}, unless you send one by hand.`
  const [{ n }] = await db.select({ n: count() }).from(subscribers).where(and(onTheList('subscribers'), eq(subscribers.frequency, 'weekly')))
  return n ? `It was also the one for weekly readers. They get nothing until ${next}, unless you send them one by hand.` : ''
}
