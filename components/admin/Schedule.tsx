'use client'

import { useCallback, useEffect, useState } from 'react'
import Glide from '../kit/Glide'
import Skeleton from '../kit/Skeleton'
import Switch from '../kit/Switch'
import { clockText } from '@/lib/sun'
import { previewAt } from '@/lib/morning'
import { weeklyReadersDay } from '@/lib/schedule'
import { ask, why } from './ask'
import { say } from './Say'

type Data = { schedule_frequency: string; autosend_enabled: string; schedule_day: string; ai_drafts: string; nextSend: string; stoppedToday: boolean; issueDate: string }
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function Schedule() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('')
  const load = useCallback(async () => { try { setData(await ask<Data>('/api/schedule')); setError('') } catch (err) { setError(why(err)) } }, [])
  useEffect(() => { load() }, [load])

  async function save(change: Partial<Data>) {
    if (!data) return
    const before = data
    setData({ ...data, ...change }) // the switch moves now; it goes back if the save fails
    try { await ask('/api/schedule', { [Object.keys(change)[0]]: Object.values(change)[0] }); await load(); say('Saved') }
    catch (err) { setData(before); say(`Not saved. ${why(err)}`, true) }
  }

  return (
    <>
      <h1 className="desk-h">Schedule</h1>
      {/* A failed load shows no switches, so a click can never save a guess. */}
      {error && !data ? <p className="now-line">{error} <button type="button" className="link" onClick={load}>Try again</button></p> : (
        <Skeleton ready={!!data} rows={3} height={96}>
          {data && (
            <div className="sets">
              <section>
                <h2>Send on its own</h2>
                <Switch label={data.autosend_enabled === 'true' ? 'On' : 'Off'} checked={data.autosend_enabled === 'true'} onChange={on => save({ autosend_enabled: on ? 'true' : 'false' })} />
                <p>{data.autosend_enabled === 'true' ? `Next: ${data.nextSend}.${data.stoppedToday ? ' You stopped today’s.' : ''}` : 'Nothing goes out by itself. You can still send from Write.'}</p>
              </section>
              <section>
                <h2>Which mornings</h2>
                <Glide label="Which mornings" value={data.schedule_frequency} onChange={v => save({ schedule_frequency: v })} className="k-glide--wrap"
                  options={[{ value: 'daily', label: 'Every day' }, { value: 'weekdays', label: 'Weekdays' }, { value: 'weekly', label: 'Once a week' }, { value: 'manual', label: 'None' }]} />
              </section>
              {data.schedule_frequency !== 'manual' && (
                <section>
                  <h2>{data.schedule_frequency === 'weekly' ? 'Which day' : 'Weekly readers’ day'}</h2>
                  <Glide label="Day of the week" value={data.schedule_day} onChange={v => save({ schedule_day: v })} className="k-glide--wrap" options={DAYS.map((d, i) => ({ value: String(i), label: <><span aria-hidden="true">{d.slice(0, 3)}</span><span className="sr">{d}</span></> }))} />
                  <p>{data.schedule_frequency === 'weekly' ? `One issue a week, on ${DAYS[Number(data.schedule_day)]}. Every reader gets it, daily and weekly.` : weeklyReadersDay(data) !== Number(data.schedule_day) ? `Nothing goes out on a ${DAYS[Number(data.schedule_day)]}, so weekly readers get ${DAYS[weeklyReadersDay(data)]}’s issue. Daily readers get every issue.` : `Daily readers get every issue. Weekly readers get only ${DAYS[Number(data.schedule_day)]}’s.`}</p>
                </section>
              )}
              <section>
                <h2>If you don’t write one</h2>
                <Switch label={data.ai_drafts === 'true' ? 'AI drafts it' : 'Nothing goes out'} checked={data.ai_drafts === 'true'} onChange={on => save({ ai_drafts: on ? 'true' : 'false' })} />
                <p>{data.ai_drafts === 'true' ? 'Readers see “Drafted overnight with AI” on those. It never replaces something you wrote.' : 'An AI draft that’s already there won’t go out either. The morning shows as a gap on the site’s calendar.'}</p>
              </section>
              <section>
                <h2>How a morning works</h2>
                <ol className="steps">
                  <li><b>The night before</b><span>You write it, any time you like.</span></li>
                  {data.ai_drafts === 'true' && <li><b>2:41 AM</b><span>If you didn’t, AI drafts one in English and Chinese.</span></li>}
                  <li><b>{clockText(previewAt(data.issueDate))}</b><span>The preview is emailed to you with a link to stop it. That job runs on UTC, so it’s an hour later in summer.</span></li>
                  <li><b>7:00 AM</b><span>It goes out, unless you stopped it or never got the preview.</span></li>
                  <li><b>Noon</b><span>If something broke, retries end here. A late issue is held, not sent.</span></li>
                </ol>
              </section>
            </div>
          )}
        </Skeleton>
      )}
    </>
  )
}
