'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import Hold from '../kit/Hold'
import Skeleton from '../kit/Skeleton'
import { morning, without } from '@/lib/morning'
import { clockText } from '@/lib/sun'
import { SEND_REASON_TEXT, type SendBlockReason } from '@/lib/schedule'
import type { PreviewItem } from '@/app/api/preview/route'
import type { SendLogRow, SentEmail } from '@/lib/schema'
import type { SettingsWarning } from '@/lib/settings'
import { ask, longDay, LOST, outcome, type Outcome, readers, stamp, unsure, why } from './ask'
import Line from './Line'
import Missed, { type Got } from './Missed'
import { landed, unskipped, type Done } from './Previews'
import { say } from './Say'

interface Facts {
  items: PreviewItem[]; settings: { schedule_frequency: string; autosend_enabled: string; schedule_day: string; ai_drafts: string }
  log: SendLogRow[]; warnings: SettingsWarning[]; today: string
  /** The newest thing sent, and this day's own issue. They differ once something else goes out later the same day. */
  latest: SentEmail | null; own: SentEmail | null; got: Got | null; ownGot: Got | null
}

async function facts(): Promise<Facts> {
  const [preview, schedule, history] = await Promise.all([
    ask<{ items: PreviewItem[]; warnings: SettingsWarning[]; today: string }>('/api/preview'),
    ask<Facts['settings'] & { log: SendLogRow[] }>('/api/schedule'),
    ask<{ emails: SentEmail[]; today: SentEmail | null }>('/api/history?limit=1'),
  ])
  const latest = history.emails[0] ?? null, own = history.today
  const who = (e: SentEmail | null) => e ? ask<Got>(`/api/deliveries?id=${e.id}`).catch(() => null) : null
  const got = await who(latest), ownGot = own?.id === latest?.id ? got : await who(own)
  return { items: preview.items, warnings: preview.warnings, settings: schedule, log: schedule.log, latest, own, got, ownGot, today: preview.today }
}

const spoken = (r: SendLogRow) => r.message && r.message in SEND_REASON_TEXT ? SEND_REASON_TEXT[r.message as SendBlockReason] : r.message

/** Today's issue by hand. Quiet when it isn't the thing to do next. */
function SendNow({ id, onDone, quiet }: { id: number; onDone: () => Promise<unknown>; quiet?: boolean }) {
  const [n, setN] = useState<number | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { ask<{ readers: number }>('/api/send?date=today').then(r => setN(r.readers)).catch(() => {}) }, [])
  async function send() {
    setBusy(true)
    try { const r = await ask<Outcome>('/api/send', { draftId: id }); say(r.alreadySent ? `It was out already, so nobody was mailed. ${readers(r.sent)} ${r.sent === 1 ? 'has' : 'have'} it.` : outcome(r), r.errors > 0); await onDone() }
    catch (err) { say(why(err), true); await onDone() } finally { setBusy(false) }
  }
  return <Hold className={quiet ? 'btn--line' : 'btn--sun'} holding="Keep holding to send" disabled={busy || n === 0} onConfirm={send}>{busy ? 'Sending' : n === 0 ? 'Nobody to send it to' : `Hold to send it now${n ? ` to ${readers(n)}` : ''}`}</Hold>
}

export default function Today() {
  const [f, setF] = useState<Facts | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [now, setNow] = useState<Date | null>(null), [seen, setSeen] = useState<Date | null>(null)
  const load = useCallback(async () => {
    try { const now = await facts(); setF(now); setNow(new Date()); setSeen(new Date()); setError(''); return now } catch (err) { setError(why(err)); return null }
  }, [])
  useEffect(() => {
    load()
    // A phone left on the nightstand shows this morning, not last night. The clock and the facts move together:
    // a new time over old facts said "Going out now" about an issue that was out.
    const wake = () => { if (document.visibilityState === 'visible') load() }
    const tick = setInterval(wake, 60_000)
    document.addEventListener('visibilitychange', wake); window.addEventListener('focus', wake)
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake) }
  }, [load])

  async function act(date: string, action: 'skip' | 'unskip' | 'import' | 'email', done: string) {
    setBusy(true)
    try { const r = await ask<Done>('/api/preview', { date, action }); say(r.sentTo ? `Preview sent to ${r.sentTo}` : action === 'unskip' ? unskipped(f!.items.find(i => i.issueDate === date)!, r, f!.today) : r.stopped ? `Stopped. ${r.stopped}` : done); await load() }
    catch (err) {
      const item = (x: Facts | null) => x?.items.find(i => i.issueDate === date), before = item(f), now = await load()
      if (unsure(err) && landed(action, before, item(now))) say(LOST); else say(why(err), true)
    } finally { setBusy(false) }
  }

  if (error && !f) return <div className="now"><h1>Can’t tell yet</h1><p className="now-line">{error}</p><div className="row"><button type="button" className="btn" onClick={load}>Try again</button></div></div>

  const m = f && now ? morning({ now, settings: f.settings, items: f.items, latest: f.own && { ...f.own, ...(f.ownGot && { without: without(f.ownGot.counts) }) } }) : null
  const item = m ? f!.items.find(i => i.issueDate === m.date) : undefined
  // Today's, when the page has moved on to tomorrow and today never went out.
  const unsent = m?.missedToday ? f!.items.find(i => i.issueDate === f!.today && i.draftId && !i.sent) : undefined
  const reason = m?.missedToday ? f!.log.find(r => r.job === 'send' && r.issueDate === f!.today && r.status !== 'ok') : undefined
  const broke = f?.ownGot?.missed.find(r => r.error)?.error
  const by = m?.state === 'out' || m?.state === 'partial' ? f!.own?.writtenBy : item?.writtenBy
  const subject = m && (m.state === 'out' || m.state === 'partial') ? f!.own?.subject : item?.html ? item.subject : null

  const ownN = f?.ownGot?.counts.sent || f?.own?.recipientCount || 0, lastN = f?.got?.counts.sent || f?.latest?.recipientCount || 0
  const { left, maybe, asking } = f?.ownGot ? without(f.ownGot.counts) : { left: 1, maybe: 0, asking: 0 }
  // The one thing to do about an AI draft that won't go out.
  const aiOff = m?.state === 'held' && item?.reason === 'ai_off'

  return (
    <Skeleton ready={!!m} rows={5} height={72} label="Checking on the next issue">
      {m && f && (
        <>
          {error && <p className="now-miss" role="alert">This page is from {seen ? stamp(seen) : 'earlier'} and couldn’t refresh. {error} <button type="button" className="link" onClick={load}>Try again</button></p>}
          <section className="now" data-state={m.state}>
            <p className="when">{longDay(m.date)}</p>
            <h1>{m.title}</h1>
            <p className="now-line">{m.line}{m.state === 'out' && ownN > 0 && ` ${readers(ownN)} ${ownN === 1 ? 'has' : 'have'} it.`}</p>
            {m.state === 'failed' && broke && <p className="now-miss">The mail service said: {broke}</p>}
            {subject && <p className="now-subject">{subject}{item && <span className="when">{by === 'owner' ? 'By you' : item.authorKnown ? 'Drafted with AI' : 'Marked as AI until you say who wrote it'}, {item.words} words, {item.hasZh ? 'with a Chinese edition' : 'no Chinese edition'}</span>}</p>}
            {item?.tooLongKb && <p className="now-miss">It’s {item.tooLongKb} KB. Gmail cuts emails off near 100 KB and hides the Unsubscribe link. Shorten it.</p>}
            <div className="row">
              {(m.state === 'late' || (m.state === 'failed' && !maybe)) && item?.draftId && <SendNow id={item.draftId} onDone={load} />}
              {(m.state === 'late' || m.state === 'failed') && <Link className="btn" href={`/preview?date=${m.date}`}>Read it</Link>}
              {aiOff && <Link className="btn btn--sun" href={`/compose/en?date=${m.date}&own=1`}>Write your own</Link>}
              {(m.state === 'ready' || m.state === 'due' || m.state === 'held') && <Link className={aiOff ? 'btn' : 'btn btn--sun'} href={`/preview?date=${m.date}`}>Read it</Link>}
              {(m.state === 'ready' || m.state === 'due' || (m.state === 'failed' && !m.byHand)) && <Hold holding="Keep holding to stop it" disabled={busy} onConfirm={() => act(m.date, 'skip', 'Stopped')}>Hold to stop it</Hold>}
              {m.state === 'partial' && left + asking > 0 && !m.byHand && !item?.skipped && <Hold holding="Keep holding to stop it" disabled={busy} onConfirm={() => act(m.date, 'skip', 'Stopped')}>Hold to stop the rest</Hold>}
              {m.state === 'held' && item?.reason === 'no_preview' && <button type="button" className="btn" disabled={busy} onClick={() => act(m.date, 'email', 'Preview sent')}>Email me the preview</button>}
              {m.state === 'skipped' && m.byHand && <Link className="btn btn--sun" href="/compose/en">Write the next issue</Link>}
              {m.state === 'skipped' && m.byHand && item?.draftId && <SendNow quiet id={item.draftId} onDone={load} />}
              {m.state === 'skipped' && !m.byHand && <button type="button" className="btn btn--sun" disabled={busy} onClick={() => act(m.date, 'unskip', '')}>Send it after all</button>}
              {m.state === 'found' && <button type="button" className="btn btn--sun" disabled={busy} onClick={() => act(m.date, 'import', 'Picked up')}>{busy ? 'Picking it up' : 'Pick it up'}</button>}
              {(m.state === 'missing' || m.state === 'waiting') && <Link className="btn btn--sun" href={`/compose/en?date=${m.date}`}>Write {m.tomorrow ? 'tomorrow’s' : 'today’s'} issue</Link>}
              {(m.state === 'ready' || (m.state === 'skipped' && !m.byHand)) && item?.writtenBy === 'ai' && item.authorKnown && <Link className="btn" href={`/compose/en?date=${m.date}&own=1`}>Write your own instead</Link>}
              {(m.state === 'off' || m.state === 'rest') && <Link className="btn btn--sun" href="/schedule">Open the schedule</Link>}
              {m.state === 'out' && f.own?.slug && <a className="btn btn--sun" href={`/issues/${f.own.slug}`}>See it on the site</a>}
            </div>
            {(m.state === 'partial' || ((m.state === 'failed' || m.state === 'skipped') && maybe > 0 && !m.tomorrow)) && f.ownGot && <Missed got={f.ownGot} onDone={load} />}
            <Line m={m} />
            <p className="when">Sunrise in Toronto is {clockText(m.sunrise)}.</p>
            {m.missedToday && (
              <div className="now-miss">
                <p>{maybe > 0 ? `The mail service never answered about today’s issue, so ${readers(maybe)} may have it.` : unsent?.skipped ? 'You stopped today’s issue, so nothing went out.' : <>Nothing went out today. {reason && spoken(reason)?.replace(' is switched off', ' was switched off')}</>}{unsent && ` “${unsent.subject}” is still here.`}</p>
                {unsent && <div className="row"><SendNow quiet id={unsent.draftId!} onDone={load} /><Link className="btn btn--line" href={`/compose/en?date=${unsent.issueDate}`}>Read it</Link></div>}
              </div>
            )}
          </section>

          <div className="desk-cols">
            {(!['out', 'partial', 'failed'].includes(m.state) || f.latest?.id !== f.own?.id) && <section>
              <h2>Last issue</h2>
              {f.latest ? (
                <>
                  <p className="last-subject">{f.latest.subject}</p>
                  <p className="when">{stamp(f.latest.sentAt)}. {readers(lastN)} {lastN === 1 ? 'has' : 'have'} it.</p>
                  {f.got && <Missed got={f.got} onDone={load} />}
                  <Link className="more" href="/history">Every issue sent</Link>
                </>
              ) : <p>Nothing has gone out yet.</p>}
            </section>}
            <section>
              <h2>{f.warnings.length ? 'Needs fixing' : 'Nothing to fix'}</h2>
              {f.warnings.length
                ? <ul className="fix">{f.warnings.map(w => <li key={w.message}>{w.message}{/^[a-z]/.test(w.key) && <> <Link href={`/settings#${w.key}`}>Fix it</Link></>}</li>)}</ul>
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
