// Issues the nightly Routine commits to the repo's queue folder on GitHub.
// Read straight from raw.githubusercontent.com / api.github.com, no token
// needed: the repository is public and the issue is public at 7 AM anyway.

import { cut } from '@/lib/settings'

export const QUEUE_REPO = process.env.QUEUE_REPO || 'idontreallyknow-20/newsletter'
const RAW = `https://raw.githubusercontent.com/${QUEUE_REPO}`
// The nightly Routine commits to the `queue` branch, which does not trigger a
// Vercel deploy. `main` is checked second so a hand-committed file also works.
export const QUEUE_REFS = ['queue', 'main'] as const

/** `npm run local` promises that nothing leaves the machine, so there is no queue there. */
const local = () => !!process.env.DATABASE_LOCAL_ENDPOINT

export interface QueuedIssue { subject: string; bodyMarkdown: string; previewText: string }

const CHINESE_START = /^[\p{Script=Han}\u3000-\u303f\uff00-\uffef]/u, CHINESE_END = /[\p{Script=Han}\u3000-\u303f\uff00-\uffef]$/u
/**
 * AI writes clause dashes and this newsletter has none, so they become commas.
 * An en dash with nothing around it joins two things (2.5–2.75%, Monday–Friday)
 * and stays, as do web addresses and the dash of Chinese text.
 */
export const withoutDashes = (text: string): string => text.replace(/https?:\/\/[^\s<>"]+|\]\((?:[^\s()]|\([^\s()]*\))*|[ \t]*[—–]+[ \t]*/g, (found, at: number) => {
  if (!/^[ \t]*[—–]/.test(found)) return found
  const before = text.slice(0, at), after = text.slice(at + found.length)
  if (CHINESE_END.test(before) || CHINESE_START.test(after)) return found
  if (/^[—–]$/.test(found) && /\d%?$/.test(before) && /^[$€£¥]?\d/.test(after)) return '–'
  return found === '–' && /\S$/.test(before) && /^\S/.test(after) ? found : ', '
})

export function normalizeQueued(j: { subject?: string; bodyMarkdown?: string; previewText?: string }, lang: 'en' | 'zh' = 'en'): QueuedIssue | null {
  if (!j.subject || !j.bodyMarkdown || j.bodyMarkdown.length < 200) return null
  const bodyMarkdown = (lang === 'zh' ? j.bodyMarkdown : withoutDashes(j.bodyMarkdown)).trim()
  const previewText = cut((j.previewText || bodyMarkdown.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#')) || '').replace(/[*_`]/g, ''), 140)
  return { subject: cut(j.subject.trim(), 200), bodyMarkdown, previewText }
}

/** A draft committed to the repo's queue folder for this date, if any. */
export async function queuedFromGitHub(issueDate: string, lang: 'en' | 'zh'): Promise<QueuedIssue | null> {
  if (local()) return null
  for (const ref of QUEUE_REFS) {
    try {
      const res = await fetch(`${RAW}/${ref}/queue/${issueDate}.${lang}.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(8_000) })
      if (!res.ok) continue
      const parsed = normalizeQueued(await res.json(), lang)
      if (parsed) return parsed
    } catch { /* try the next ref */ }
  }
  return null
}

/** The list is asked for each time Today refreshes, and GitHub answers 60 questions an hour. Two minutes old is new enough. */
let listed: { at: number; dates: string[] } | null = null
const FRESH_MS = 2 * 60_000

/** Every date that has an English file in queue/ on the queue branch, newest first. */
export async function listQueuedDates(): Promise<string[]> {
  if (local()) return []
  if (listed && Math.abs(Date.now() - listed.at) < FRESH_MS) return listed.dates
  try {
    const res = await fetch(`https://api.github.com/repos/${QUEUE_REPO}/contents/queue?ref=queue`, {
      cache: 'no-store', signal: AbortSignal.timeout(8_000),
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'dailybriefhq' },
    })
    if (!res.ok) return listed?.dates ?? []
    const files = await res.json() as Array<{ name: string }>
    const dates = files
      .map(f => /^(\d{4}-\d{2}-\d{2})\.en\.json$/.exec(f.name)?.[1])
      .filter((d): d is string => !!d)
      .sort()
      .reverse()
    listed = { at: Date.now(), dates }
    return dates
  } catch { return listed?.dates ?? [] }
}
