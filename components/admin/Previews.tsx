'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import Glide from '../kit/Glide'
import Hold from '../kit/Hold'
import Progress from '../kit/Progress'
import Skeleton from '../kit/Skeleton'
import type { PreviewItem } from '@/app/api/preview/route'
import { sendWindow } from '@/lib/schedule'
import { ask, longDay, stamp, why } from './ask'
import Mail from './Mail'
import { say } from './Say'

type Data = { today: string; items: PreviewItem[]; ownerEmail: string }

export default function Previews({ date }: { date?: string }) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('')
  const [picked, setPicked] = useState(date ?? ''), [lang, setLang] = useState<'en' | 'zh'>('en')
  const [busy, setBusy] = useState(''), [mailed, setMailed] = useState('')
  const load = useCallback(async () => { try { setData(await ask<Data>('/api/preview')); setError('') } catch (err) { setError(why(err)) } }, [])
  useEffect(() => { load() }, [load])

  const item = data?.items.find(i => i.issueDate === picked) ?? data?.items[0]
  async function act(action: 'email' | 'skip' | 'unskip' | 'import') {
    if (!item) return
    setBusy(action)
    try {
      const r = await ask<{ sentTo?: string }>('/api/preview', { date: item.issueDate, action })
      if (action === 'email') { setMailed(item.issueDate); setTimeout(() => setMailed(''), 3000) }
      say(r.sentTo ? `Sent to ${r.sentTo}` : action === 'skip' ? 'Stopped. Nobody gets this issue.' : 'Back on. It goes out at 7:00.')
      await load()
    } catch (err) { say(why(err), true) } finally { setBusy('') }
  }
  const held = !!item && !!data && !item.sent && item.issueDate === data.today && sendWindow() === 'too_late'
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
                  <p className="now-line">{item.sent ? 'This went out to readers.' : held ? 'It’s past noon, so this one was held. Nobody got it, and it won’t go out late.' : item.blocker ?? `It goes out around 7:00 AM. Your copy was emailed ${item.previewSentAt ? stamp(item.previewSentAt) : ''}.`}</p>
                  <p className="when">{item.writtenBy === 'owner' ? 'By you.' : 'Drafted with AI.'}{item.zhStale ? ' The Chinese edition was for the AI draft you replaced, so Chinese readers get this in English unless you write one.' : ''}</p>
                  {item.tooLongKb && <p className="now-miss">It’s {item.tooLongKb} KB. Gmail cuts emails off near 100 KB and hides the Unsubscribe link. Shorten it.</p>}
                  <div className="row">
                    {item.source === 'github' ? <button type="button" className="btn btn--sun" disabled={!!busy} onClick={() => act('import')}>{busy ? 'Picking it up' : 'Pick it up'}</button> : (
                      <>
                        {!item.sent && item.draftId && <Link className="btn btn--sun" href={`/compose/en?draft=${item.draftId}`}>Fix something</Link>}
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
