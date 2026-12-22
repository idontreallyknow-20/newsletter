// The calendar of what went out. Works on dates only, so it is the same
// everywhere: a day is a day in Toronto.
export interface Day { date: string; kind: 'before' | 'issue' | 'missed' | 'today' | 'next' | 'ahead' }

const ms = (d: string) => Date.parse(`${d}T12:00:00Z`)
const text = (n: number) => new Date(n).toISOString().slice(0, 10)
const DAY = 86400000

export const addDays = (d: string, n: number) => text(ms(d) + n * DAY)

/**
 * Whole weeks, Sunday to Saturday, up to the one holding the next issue. Never
 * more than `weeks` of them. A morning after the first issue with nothing sent
 * is a miss, and every miss is counted even when its week is no longer shown.
 */
export function calendar(dates: string[], today: string, next: string, weeks = 5): { days: Day[]; missed: number } {
  if (!dates.length) return { days: [], missed: 0 }
  const sent = new Set(dates), first = [...dates].sort()[0]
  const sunday = (d: string) => addDays(d, -new Date(ms(d)).getUTCDay())
  const end = addDays(sunday(next), 6), start = [sunday(first), addDays(end, 1 - weeks * 7)].sort()[1]
  const days: Day[] = []
  let missed = 0
  for (let date = sunday(first); date <= end; date = addDays(date, 1)) {
    const kind = sent.has(date) ? 'issue' : date < first ? 'before' : date === next ? 'next' : date === today ? 'today' : date > today ? 'ahead' : 'missed'
    if (kind === 'missed') missed++
    if (date >= start) days.push({ date, kind })
  }
  return { days, missed }
}
