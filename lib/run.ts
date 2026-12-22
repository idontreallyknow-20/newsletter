// The calendar of what went out. Works on dates only, so it is the same
// everywhere: a day is a day in Toronto.
export interface Day { date: string; kind: 'before' | 'issue' | 'missed' | 'today' | 'ahead' }
export interface Month { key: string; first: number; days: Day[] }

const ms = (d: string) => Date.parse(`${d}T12:00:00Z`)
const text = (n: number) => new Date(n).toISOString().slice(0, 10)
const DAY = 86400000

export const addDays = (d: string, n: number) => text(ms(d) + n * DAY)

/** Months from the first issue to today, newest first. A morning after the first issue with nothing sent is a miss. */
export function calendar(dates: string[], today: string): { months: Month[]; missed: number } {
  if (!dates.length) return { months: [], missed: 0 }
  const sent = new Set(dates), first = [...dates].sort()[0]
  const months: Month[] = []
  let missed = 0
  for (let key = first.slice(0, 7); key <= today.slice(0, 7);) {
    const [y, m] = key.split('-').map(Number)
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const days = Array.from({ length: count }, (_, i): Day => {
      const date = `${key}-${String(i + 1).padStart(2, '0')}`
      const kind = sent.has(date) ? 'issue' : date < first ? 'before' : date > today ? 'ahead' : date === today ? 'today' : 'missed'
      if (kind === 'missed') missed++
      return { date, kind }
    })
    months.unshift({ key, first: new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days })
    key = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  }
  return { months, missed }
}
