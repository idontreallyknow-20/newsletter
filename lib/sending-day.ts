import { cache } from 'react'
import { loadSettings } from '@/lib/cron'
import { weeklyDay } from '@/lib/schedule'

/** 0 is Sunday. A page still has to load when the database does not, so it falls back to the default day. */
export const sendingDay = cache(async (): Promise<number> => {
  try { return weeklyDay(await loadSettings()) } catch { return weeklyDay({}) }
})
