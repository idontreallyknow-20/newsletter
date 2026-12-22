'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import Hold from '../kit/Hold'
import Skeleton from '../kit/Skeleton'
import { morning } from '@/lib/morning'
import { clockText } from '@/lib/sun'
import { SEND_REASON_TEXT, type SendBlockReason } from '@/lib/schedule'
import type { PreviewItem } from '@/app/api/preview/route'
import type { SendLogRow, SentEmail } from '@/lib/schema'
import type { SettingsWarning } from '@/lib/settings'
import { ask, longDay, readers, stamp, why } from './ask'
import Line from './Line'
import Missed, { type Got } from './Missed'
import { unskipped } from './Previews'
import { say } from './Say'

interface Facts {
  items: PreviewItem[]; settings: { schedule_frequency: string; autosend_enabled: string; schedule_day: string; ai_drafts: string }
  log: SendLogRow[]; warnings: SettingsWarning[]; latest: SentEmail | null; got: Got | null; today: string
}

async function facts(): Promise<Facts> {
  const [preview, schedule, history] = await Promise.all([
    ask<{ items: PreviewItem[]; warnings: SettingsWarning[]; today: string }>('/api/preview'),
    ask<Facts['settings'] & { log: SendLogRow[] }>('/api/schedule'),
    ask<{ emails: SentEmail[] }>('/api/history?limit=1'),
  ])
  const latest = history.emails[0] ?? null
  const got = latest ? await ask<Got>(`/api/deliveries?id=${latest.id}`).catch(() => null) : null
  return { items: preview.items, warnings: preview.warnings, settings: schedule, log: schedule.log, latest, got, today: preview.today }
}

const spoken = (r: SendLogRow) => r.message && r.message in SEND_REASON_TEXT ? SEND_REASON_TEXT[r.message as SendBlockReason] : r.message

/** Today's issue by hand, for a morning whose last run is over. */
function SendNow({ id, onDone }: { id: number; onDone: () => Promise<void> }) {
  const [n, setN] = useState<number | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { ask<{ readers: number }>('/api/send?date=today').then(r => setN(r.readers)).catch(() => {}) }, [])
  async function send() {
    setBusy(true)
    try { const r = await ask<{ sent: number; errors: number }>('/api/send', { draftId: id }); say(r.errors ? `${readers(r.sent)} have it. ${r.errors} missed it.` : `Sent to ${readers(r.sent)}.`, r.errors > 0); await onDone() }
    catch (err) { say(why(err), true) } finally { setBusy(false) }
  }
  return <Hold className="btn--sun" holding="Keep holding to send" disabled={busy || n === 0} onConfirm={send}>{busy ? 'Sending' : n === 0 ? 'Nobody to send it to' : `Hold to send it now${n ? ` to ${readers(n)}` : ''}`}</Hold>
}

export default function Today() {
  const [f, setF] = useState<Facts | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [now, setNow] = useState<Date | null>(null), [seen, setSeen] = useState<Date | null>(null)
  const load = useCallback(async () => {
    try { setF(await facts()); setNow(new Date()); setSeen(new Date()); setError('') } catch (err) { setError(why(err)) }
  }, [])
  useEffect(() => {
    load()
    // A phone left on the nightstand shows this morning, not last night.
    const wake = () => { if (document.visibilityState === 'visible') load() }
    const tick = setInterval(() => setNow(new Date()), 60_000)
    document.addEventListener('visibilitychange', wake)
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', wake) }
  }, [load])

  async function act(date: string, action: 'skip' | 'unskip' | 'import' | 'email', done: string) {
    setBusy(true)
    try { const r = await ask<{ sentTo?: string; willSend?: boolean }>('/api/preview', { date, action }); say(r.sentTo ? `Preview sent to ${r.sentTo}` : action === 'unskip' ? unskipped(f!.items.find(i => i.issueDate === date)!, r.willSend, f!.today) : done); await load() }
    catch (err) { say(why(err), true) } finally { setBusy(false) }
  }

  if (error && !f) return <div className="now"><h1>Can’t tell yet</h1><p className="now-line">{error}</p><div className="row"><button type="button" className="btn" onClick={load}>Try again</button></div></div>

  const m = f && now ? morning({ now, settings: f.settings, items: f.items, latest: f.latest }) : null
  const item = m ? f!.items.find(i => i.issueDate === m.date) : undefined
  // Today's, when the page has moved on to tomorrow and today never went out.
  const unsent = m?.missedToday ? f!.items.find(i => i.issueDate === f!.today && i.draftId && !i.sent) : undefined
  const by = m?.state === 'out' || m?.state === 'partial' ? f!.latest?.writtenBy : item?.writtenBy
  const subject = m && (m.state === 'out' || m.state === 'partial') ? f!.latest?.subject : item?.html ? item.subject : null

  return (
    <Skeleton ready={!!m} rows={5} height={72} label="Checking on the next issue">
      {m && f && (
        <>
          {error && <p className="now-miss" role="alert">This page is from {seen ? stamp(seen) : 'earlier'} and couldn’t refresh. {error} <button type="button" className="link" onClick={load}>Try again</button></p>}
          <section className="now" data-state={m.state}>
            <p className="when">{longDay(m.date)}</p>
            <h1>{m.title}</h1>
            <p className="now-line">{m.line}{m.state === 'out' && f.latest && ` ${readers(f.got?.counts.sent || f.latest.recipientCount || 0)} ${(f.got?.counts.sent || f.latest.recipientCount) === 1 ? 'has' : 'have'} it.`}</p>
            {m.missedToday && <p className="now-miss">Nothing went out today. {spoken(f.log.find(r => r.job === 'send') ?? { message: null } as SendLogRow)?.replace(' is switched off', ' was switched off')}{unsent && ' You can still send it.'}</p>}
            {unsent && <div className="row"><SendNow id={unsent.draftId!} onDone={load} /><Link className="btn" href={`/compose/en?date=${unsent.issueDate}`}>Read it first</Link></div>}
            {subject && <p className="now-subject">{subject}{item && <span className="when">{by === 'owner' ? 'By you' : item.authorKnown ? 'Drafted with AI' : 'Marked as AI until you say who wrote it'}, {item.words} words, {item.hasZh ? 'with a Chinese edition' : 'no Chinese edition'}</span>}</p>}
            {item?.tooLongKb && <p className="now-miss">It’s {item.tooLongKb} KB. Gmail cuts emails off near 100 KB and hides the Unsubscribe link. Shorten it.</p>}
            <div className="row">
              {m.state === 'late' && item?.draftId && <SendNow id={item.draftId} onDone={load} />}
              {m.state === 'late' && <Link className="btn" href={`/preview?date=${m.date}`}>Read it</Link>}
              {(m.state === 'ready' || m.state === 'due' || m.state === 'held') && <Link className="btn btn--sun" href={`/preview?date=${m.date}`}>Read it</Link>}
              {(m.state === 'ready' || m.state === 'due') && <Hold holding="Keep holding to stop it" disabled={busy} onConfirm={() => act(m.date, 'skip', 'Stopped. Nobody gets this issue.')}>Hold to stop it</Hold>}
              {m.state === 'held' && item?.source === 'database' && !item.previewSentAt && <button type="button" className="btn" disabled={busy} onClick={() => act(m.date, 'email', 'Preview sent')}>Email me the preview</button>}
              {m.state === 'skipped' && <button type="button" className="btn btn--sun" disabled={busy} onClick={() => act(m.date, 'unskip', '')}>Send it after all</button>}
              {m.state === 'found' && <button type="button" className="btn btn--sun" disabled={busy} onClick={() => act(m.date, 'import', 'Picked up')}>{busy ? 'Picking it up' : 'Pick it up'}</button>}
              {(m.state === 'missing' || m.state === 'waiting') && <Link className={unsent ? 'btn' : 'btn btn--sun'} href={`/compose/en?date=${m.date}`}>Write {m.tomorrow ? 'tomorrow’s' : 'today’s'} issue</Link>}
              {(m.state === 'ready' || m.state === 'skipped') && item?.writtenBy === 'ai' && item.authorKnown && <Link className="btn" href={`/compose/en?date=${m.date}&own=1`}>Write your own instead</Link>}
              {(m.state === 'off' || m.state === 'rest') && <Link className="btn btn--sun" href="/schedule">Open the schedule</Link>}
              {m.state === 'out' && f.latest?.slug && <a className="btn btn--sun" href={`/issues/${f.latest.slug}`}>See it on the site</a>}
            </div>
            {m.state === 'partial' && f.got && <Missed got={f.got} onDone={load} />}
            <Line m={m} />
            <p className="when">Sunrise in Toronto is {clockText(m.sunrise)}.</p>
          </section>

          <div className="desk-cols">
            {m.state !== 'out' && m.state !== 'partial' && <section>
              <h2>Last issue</h2>
              {f.latest ? (
                <>
                  <p className="last-subject">{f.latest.subject}</p>
                  <p className="when">{stamp(f.latest.sentAt)}. {readers(f.got?.counts.sent || f.latest.recipientCount || 0)} have it.</p>
                  {f.got && <Missed got={f.got} onDone={load} />}
                  <Link className="more" href="/history">Every issue sent</Link>
                </>
              ) : <p>Nothing has gone out yet.</p>}
            </section>}
            <section>
              <h2>{f.warnings.length ? 'Needs fixing' : 'Nothing to fix'}</h2>
              {f.warnings.length
                ? <ul className="fix">{f.warnings.map(w => <li key={w.key}>{w.message}{/^[a-z]/.test(w.key) && <> <Link href={`/settings#${w.key}`}>Fix it</Link></>}</li>)}</ul>
                : <p>Sending is set up.</p>}
            </section>
          </div>

          <section>
            <h2>What ran</h2>
            {f.log.length ? (
              <ul className="log">{f.log.slice(0, 8).map(r => <li key={r.id} data-bad={r.status === 'error' || undefined}><time>{stamp(r.createdAt)}</time><b>{r.status === 'error' ? 'Failed' : r.status === 'skipped' ? 'Didn’t run' : 'Done'}</b><span>{spoken(r)}</span></li>)}</ul>
            ) : <p>Nothing yet. The first line appears after the next morning run.</p>}
          </section>
        </>
      )}
    </Skeleton>
  )
}
