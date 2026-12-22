'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Glide from '../kit/Glide'
import Hold from '../kit/Hold'
import Progress from '../kit/Progress'
import Search from '../kit/Search'
import Skeleton from '../kit/Skeleton'
import Switch from '../kit/Switch'
import { importRows } from '@/lib/import-rows'
import type { Subscriber } from '@/lib/schema'
import { ask, readers, stamp, why } from './ask'
import { say } from './Say'

type Data = { subscribers: Subscriber[]; total: number; byStatus: Record<string, number> }
const PAGE = 100
const STATUS: Record<string, string> = { active: 'Gets it', pending: 'Not confirmed', unsubscribed: 'Left', bounced: 'Bounced', complained: 'Marked as spam', archived: 'Archived' }
const SOURCE: Record<string, string> = { site: 'on the site', confirmed: 'on the site, confirmed by email', import: 'from an imported list', dashboard: 'added by hand here' }

export default function Readers() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState('')
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [more, setMore] = useState(false)
  const latest = useRef(0)
  const get = useCallback(async (offset: number) => ask<Data>(`/api/subscribers?limit=${PAGE}&offset=${offset}&q=${encodeURIComponent(q)}${status ? `&status=${status}` : ''}`), [q, status])
  const load = useCallback(async () => {
    const mine = ++latest.current
    try { const d = await get(0); if (mine === latest.current) { setData(d); setError('') } } catch (err) { if (mine === latest.current) setError(why(err)) }
  }, [get])
  useEffect(() => { const t = setTimeout(load, q ? 220 : 0); return () => clearTimeout(t) }, [load, q])

  async function next() {
    setMore(true)
    try { const d = await get(data!.subscribers.length); setData(old => ({ ...d, subscribers: [...old!.subscribers, ...d.subscribers.filter(s => !old!.subscribers.some(o => o.id === s.id))] })) }
    catch (err) { say(why(err), true) } finally { setMore(false) }
  }
  async function remove(s: Subscriber) {
    try { await ask(`/api/subscribers/${s.id}`, undefined, 'DELETE'); say(`${s.email} is erased`); load() } catch (err) { say(why(err), true) }
  }

  async function unsubscribe(s: Subscriber) {
    try { await ask(`/api/subscribers/${s.id}`, { status: 'unsubscribed' }, 'PATCH'); say(`${s.email} won’t get any more issues`); load() } catch (err) { say(why(err), true) }
  }

  const by = data?.byStatus ?? {}, active = by.active ?? 0
  return (
    <>
      <h1 className="desk-h">Readers</h1>
      {data && <p className="now-line">{readers(active)} on the list{by.pending ? `, ${by.pending} not confirmed yet` : ''}.</p>}
      <Add onDone={load} />
      <div className="arch-tools">
        <Search value={q} onChange={setQ} label="Search names and addresses" text="Search" clear="Clear" />
        <Glide label="Show" value={status} onChange={setStatus} options={[{ value: '', label: 'All' }, { value: 'active', label: 'On the list' }, { value: 'pending', label: 'Not confirmed' }, { value: 'unsubscribed', label: 'Left' }]} />
        {data && <p role="status">{data.total.toLocaleString('en-CA')}</p>}
      </div>
      {error && !data ? <p className="now-line">{error} <button type="button" className="link" onClick={load}>Try again</button></p> : (
        <Skeleton ready={!!data} rows={8}>
          {data && (data.subscribers.length === 0 ? <p className="empty">{q || status ? 'Nobody matches that.' : 'Nobody has signed up yet.'}</p> : (
            <ul className="people">
              {data.subscribers.map(s => (
                <li key={s.id}>
                  <details name="reader">
                    <summary><b>{s.email}</b><span>{s.name}</span><span className="people-how">{s.language === 'zh' ? '中文' : 'English'}, {s.frequency === 'weekly' ? 'weekly' : 'daily'}</span><em data-status={s.status}>{STATUS[s.status] ?? s.status}</em></summary>
                    <div>
                      <p>Joined {stamp(s.createdAt)}{s.consentSource ? `, ${SOURCE[s.consentSource] ?? s.consentSource}` : ''}.{s.confirmedAt ? ` Confirmed ${stamp(s.confirmedAt)}.` : ''}</p>
                      {s.status === 'active' || s.status === 'pending' ? <p>If they asked you to stop, unsubscribe them. The record stays, and it’s what keeps them off if they turn up in an import.</p>
                        : <p>They don’t get anything. This record is what keeps them off the list.</p>}
                      <p>Erasing removes the record too. Do it only when they ask you to delete their details.</p>
                      <div className="row">
                        {(s.status === 'active' || s.status === 'pending') && <Hold holding="Keep holding to unsubscribe" onConfirm={() => unsubscribe(s)}>Hold to unsubscribe</Hold>}
                        <Hold className="btn--line" holding="Keep holding to erase" onConfirm={() => remove(s)}>Hold to erase</Hold>
                      </div>
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          ))}
          {data && data.subscribers.length < data.total && <button type="button" className="btn" disabled={more} onClick={next}>{more ? 'Loading' : `Show more (${(data.total - data.subscribers.length).toLocaleString('en-CA')} left)`}</button>}
        </Skeleton>
      )}
      <List active={active} onDone={load} />
    </>
  )
}

function Add({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(''), [name, setName] = useState(''), [zh, setZh] = useState(false), [frequency, setFrequency] = useState<'daily' | 'weekly'>('daily')
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle'), [wrong, setWrong] = useState('')
  async function add(e: React.FormEvent) {
    e.preventDefault()
    setState('busy'); setWrong('')
    try {
      await ask('/api/subscribers', { email, name, language: zh ? 'zh' : 'en', frequency })
      setEmail(''); setName(''); setState('done'); setTimeout(() => setState('idle'), 2200); onDone()
    } catch (err) { setState('idle'); setWrong(why(err)) }
  }
  return (
    <details className="add">
      <summary>Add someone who asked</summary>
      <form className="form" onSubmit={add} noValidate>
        <div className="f"><label htmlFor="a-email">Email address</label><input id="a-email" type="email" required autoComplete="off" value={email} onChange={e => setEmail(e.target.value)} aria-invalid={!!wrong || undefined} aria-describedby="a-help" /><p id="a-help">{wrong && <strong className="field-error">{wrong}. </strong>}Only add people who told you they want it. Canadian law asks for that.</p></div>
        <div className="f"><label htmlFor="a-name">Name, if you know it</label><input id="a-name" autoComplete="off" value={name} onChange={e => setName(e.target.value)} /></div>
        <div className="row"><Glide label="How often" value={frequency} onChange={setFrequency} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }]} /><Switch label="中文版" lang="zh-CN" checked={zh} onChange={setZh} /></div>
        <div className="form-end"><Progress type="submit" className="btn--sun" state={state} busy="Adding" done="Added" disabled={!email}>Add</Progress></div>
      </form>
    </details>
  )
}

/** Things done to the whole list. Kept at the bottom, away from everyday taps. */
function List({ active, onDone }: { active: number; onDone: () => void }) {
  const [busy, setBusy] = useState('')
  async function bring(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy('import')
    try {
      const Papa = (await import('papaparse')).default
      const { data } = Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: true, transformHeader: h => h.replace(/^\ufeff/, '').trim().toLowerCase() })
      const rows = importRows(data)
      if (!rows.length) throw new Error('No email column in that file. The first row has to name the columns, and one has to be "email".')
      const r = await ask<{ inserted: number; skipped: number; invalid: number }>('/api/subscribers/import', { rows })
      say(`Added ${r.inserted}. ${r.skipped > r.invalid ? ` Already here, left as they were: ${r.skipped - r.invalid}.` : ''}${r.invalid ? ` Repeats or bad addresses: ${r.invalid}.` : ''}`); onDone()
    } catch (err) { say(why(err), true) } finally { setBusy(''); e.target.value = '' }
  }
  async function archive() {
    setBusy('archive')
    try { const r = await ask<{ archived: number }>('/api/subscribers/archive-all', {}); say(`${readers(r.archived)} archived`); onDone() } catch (err) { say(why(err), true) } finally { setBusy('') }
  }
  return (
    <section className="whole">
      <h2>The whole list</h2>
      <div className="row">
        <a className="btn" href="/api/subscribers/export" download="subscribers.csv">Download as a spreadsheet</a>
        <label className="btn" aria-disabled={busy === 'import' || undefined}>{busy === 'import' ? 'Importing' : 'Import a spreadsheet'}<input className="sr" type="file" accept=".csv,text/csv" disabled={busy !== ''} onChange={bring} /></label>
      </div>
      <p>An import never changes anyone already here, so it can’t put back someone who left.</p>
      {active > 0 && (
        <details>
          <summary>Stop sending to everyone</summary>
          <div><p>Archives all {active}. Nothing is erased, but each of them has to sign up again to get another issue. To pause instead, turn off sending in Schedule.</p><Hold disabled={busy !== ''} holding="Keep holding to archive" onConfirm={archive}>Hold to archive {readers(active)}</Hold></div>
        </details>
      )}
    </section>
  )
}
