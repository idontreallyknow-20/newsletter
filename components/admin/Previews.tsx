'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import Glide from '../kit/Glide'
import Hold from '../kit/Hold'
import Progress from '../kit/Progress'
import Skeleton from '../kit/Skeleton'
import type { PreviewItem } from '@/app/api/preview/route'
import { previewAt } from '@/lib/morning'
import { runsLeft } from '@/lib/schedule'
import { clockText } from '@/lib/sun'
import { ask, longDay, LOST, stamp, unsure, why } from './ask'
import Mail from './Mail'
import { say } from './Say'

type Data = { today: string; items: PreviewItem[]; ownerEmail: string }

/** What putting a day back on does, which depends on whether a run is still to come. */
export interface Done { sentTo?: string; willSend?: boolean; previewTo?: string; previewError?: string; /** Who is left out, and who isn’t. */ stopped?: string }
export const unskipped = (item: { issueDate: string; previewSentAt: string | null }, { willSend, previewTo, previewError }: Done, today: string) =>
  !willSend ? 'Back on, but the last run of the morning is over. Press Send now to get it out.'
    : previewError ? `Back on, but your preview couldn’t be sent, so it’s on hold. ${previewError}`
    : previewTo ? `Back on. Your preview went to ${previewTo}, and it goes out this morning.`
      : item.issueDate === today ? 'Back on. It goes out this morning.' : `Back on. It goes out ${longDay(item.issueDate)} around 7:00 AM.`

/** After a press whose answer got lost: did it happen? */
export const landed = (action: string, before: PreviewItem | undefined, now: PreviewItem | undefined) =>
  action === 'skip' ? !!now?.skipped : action === 'unskip' ? !!now && !now.skipped : action === 'import' ? now?.source === 'database' : !!now?.previewSentAt && now.previewSentAt !== before?.previewSentAt

export default function Previews({ date }: { date?: string }) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('')
  const [picked, setPicked] = useState(date ?? ''), [lang, setLang] = useState<'en' | 'zh'>('en')
  const [busy, setBusy] = useState(''), [mailed, setMailed] = useState('')
  const load = useCallback(async () => { try { const d = await ask<Data>('/api/preview'); setData(d); setError(''); return d } catch (err) { setError(why(err)); return null } }, [])
  useEffect(() => {
    load()
    const wake = () => { if (document.visibilityState === 'visible') load() }
    window.addEventListener('focus', wake)
    return () => window.removeEventListener('focus', wake)
  }, [load])

  const item = data?.items.find(i => i.issueDate === picked) ?? data?.items[0]
  async function act(action: 'email' | 'skip' | 'unskip' | 'import') {
    if (!item) return
    setBusy(action)
    try {
      const r = await ask<Done>('/api/preview', { date: item.issueDate, action })
      if (action === 'email') { setMailed(item.issueDate); setTimeout(() => setMailed(''), 3000) }
      say(r.sentTo ? `Sent to ${r.sentTo}` : action === 'skip' ? `Stopped. ${r.stopped}` : unskipped(item, r, data!.today))
      await load()
    } catch (err) {
      const d = await load()
      if (unsure(err) && landed(action, item, d?.items.find(i => i.issueDate === item.issueDate))) say(LOST); else say(why(err), true)
    } finally { setBusy('') }
  }
  const held = !!item && !!data && !item.sent && item.issueDate === data.today && !runsLeft()
  const day = (d: string) => d === data?.today ? 'Today' : longDay(d).replace(/, .*/, '')

  return (
    <>
      <h1 className="desk-h">Preview</h1>
      {error && !data ? <p className="now-line">{error} <button type="button" className="link" onClick={load}>Try again</button></p> : (
        <Skeleton ready={!!data} rows={6} height={64} label="Loading the next issue">
          {data && !item && <div className="empty"><p>Nothing is written for today or later. It shows up here as soon as it is.</p><Link className="btn" href="/dashboard">See what’s next</Link></div>}
          {data && item && (
            <>
              {data.items.length > 1 && <Glide label="Which issue" value={item.issueDate} onChange={setPicked} options={data.items.map(i => ({ value: i.issueDate, label: day(i.issueDate) }))} />}
              <div className="read">
                <div className="read-side">
                  <p className="when">{longDay(item.issueDate)}</p>
                  <h2>{item.subject}</h2>
                  {item.previewText && <p>{item.previewText}</p>}
                  <p className="now-line">{item.sent ? 'This went out to readers.' : held ? 'The last run of the morning is over and this didn’t go out. It won’t leave on its own now. You can still send it from Write.' : item.blocker ?? (item.previewSentAt ? `It goes out around 7:00 AM. Your copy was emailed ${stamp(item.previewSentAt)}.` : `Your copy is emailed around ${clockText(previewAt(item.issueDate))} that morning, and it goes out around 7:00 AM unless you stop it.`)}</p>
                  {item.changed && !item.sent && <p className="now-miss">You changed it after your copy was emailed. What’s on this page is what goes out.</p>}
                  <p className="when">{!item.authorKnown ? 'From before the site kept track of who wrote what, so it goes out marked as AI. ' : item.writtenBy === 'owner' ? 'By you.' : 'Drafted with AI.'}{!item.authorKnown && item.draftId && <Link href={`/compose/en?draft=${item.draftId}`}>Say who wrote it</Link>}{item.zhStale ? ' The Chinese edition is for another story, so Chinese readers get this in English unless you write one.' : ''}</p>
                  {item.tooLongKb && <p className="now-miss">It’s {item.tooLongKb} KB. Gmail cuts emails off near 100 KB and hides the Unsubscribe link. Shorten it.</p>}
                  <div className="row">
                    {item.source === 'github' ? <button type="button" className="btn btn--sun" disabled={!!busy} onClick={() => act('import')}>{busy ? 'Picking it up' : 'Pick it up'}</button> : (
                      <>
                        {!item.sent && item.draftId && <Link className="btn btn--sun" href={`/compose/en?draft=${item.draftId}`}>{held ? 'Open it in Write' : 'Fix something'}</Link>}
                        {!item.sent && item.zhDraftId && <Link className="btn" href={`/compose/zh?draft=${item.zhDraftId}`}>Fix the Chinese</Link>}
                        {item.html && <Progress type="button" state={busy === 'email' ? 'busy' : mailed === item.issueDate ? 'done' : 'idle'} busy="Sending" done="Sent" onClick={() => act('email')}>Email me this</Progress>}
                        {!item.sent && !held && (item.skipped
                          ? <button type="button" className="btn" disabled={!!busy} onClick={() => act('unskip')}>Send it after all</button>
                          : <Hold disabled={!!busy} holding="Keep holding to stop it" onConfirm={() => act('skip')}>Hold to stop it</Hold>)}
                      </>
                    )}
                  </div>
                </div>
                {item.html && (
                  <div className="read-mail">
                    {item.zhHtml && <Glide label="Edition" value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'zh', label: '中文' }]} />}
                    <Mail html={lang === 'zh' && item.zhHtml ? item.zhHtml : item.html} title={`The email for ${longDay(item.issueDate)}`} />
                  </div>
                )}
              </div>
            </>
          )}
        </Skeleton>
      )}
    </>
  )
}
