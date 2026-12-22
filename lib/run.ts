// The calendar of what went out. Works on dates only, so it is the same
// everywhere: a day is a day in Toronto.
export interface Day { date: string; kind: 'before' | 'issue' | 'missed' | 'today' | 'next' | 'ahead' }

const ms = (d: string) => Date.parse(`${d}T12:00:00Z`)
const text = (n: number) => new Date(n).toISOString().slice(0, 10)
const DAY = 86400000

export const addDays = (d: string, n: number) => text(ms(d) + n * DAY)

/**
 * Which morning the next issue is due, and whether today is already a miss.
 * From 7:00 today's is late and the clock counts to tomorrow. Nothing sends on
 * its own after noon, so from then on a day with no issue had none.
 */
export function due(dates: string[], today: string, hour: number): { next: string; over: boolean } {
  const sent = dates.includes(today)
  return { next: sent || hour >= 7 ? addDays(today, 1) : today, over: !sent && hour >= 12 }
}

/**
 * Whole weeks, Sunday to Saturday, up to the one holding the next issue. Never
 * more than `weeks` of them. A morning after the first issue with nothing sent
 * is a miss, and every miss is counted even when its week is no longer shown.
 * `over`: no issue can go out today any more, so today counts too.
 */
export function calendar(dates: string[], today: string, next: string, over = false, weeks = 5): { days: Day[]; missed: number } {
  if (!dates.length) return { days: [], missed: 0 }
  const sent = new Set(dates), first = [...dates].sort()[0]
  const sunday = (d: string) => addDays(d, -new Date(ms(d)).getUTCDay())
  const end = addDays(sunday(next), 6), start = [sunday(first), addDays(end, 1 - weeks * 7)].sort()[1]
  const days: Day[] = []
  let missed = 0
  for (let date = sunday(first); date <= end; date = addDays(date, 1)) {
    const kind = sent.has(date) ? 'issue' : date < first ? 'before' : date === next ? 'next' : date === today && !over ? 'today' : date > today ? 'ahead' : 'missed'
    if (kind === 'missed') missed++
    if (date >= start) days.push({ date, kind })
  }
  return { days, missed }
}
