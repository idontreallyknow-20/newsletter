import { cache } from 'react'
import { loadSettings } from '@/lib/cron'
import { weeklyReadersDay } from '@/lib/schedule'

/** The weekday a weekly reader gets the issue, worked out as the send and the welcome email do. 0 is Sunday. A page still has to load when the database does not, so it falls back to the default day. */
export const sendingDay = cache(async (): Promise<number> => {
  try { return weeklyReadersDay(await loadSettings()) } catch { return weeklyReadersDay({}) }
})
