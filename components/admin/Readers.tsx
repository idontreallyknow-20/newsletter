'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Glide from '../kit/Glide'
import Hold from '../kit/Hold'
import Progress from '../kit/Progress'
import Search from '../kit/Search'
import Skeleton from '../kit/Skeleton'
import Switch from '../kit/Switch'
import { openSheet, type Sheet } from '@/lib/import-rows'
import type { Subscriber } from '@/lib/schema'
import { normalizeEmail } from '@/lib/validate-email'
import { ask, LOST, readers, stamp, unsure, why } from './ask'
import { say } from './Say'

type Reader = Subscriber & { refusedAt?: string | null }
type Data = { subscribers: Reader[]; total: number; byStatus: Record<string, number> }
const PAGE = 100
const STATUS: Record<string, string> = { active: 'Gets it', pending: 'Not confirmed', unsubscribed: 'Left', bounced: 'Bounced', complained: 'Marked as spam', archived: 'Archived' }
const SOURCE: Record<string, string> = { site: 'on the site', confirmed: 'on the site, confirmed by email', import: 'from an imported list', dashboard: 'added by hand here' }

/** Who the server has under this address, asked after a press that failed. Undefined when it can't say. */
const look = (email: string) => ask<Data>(`/api/subscribers?limit=500&q=${encodeURIComponent(email)}`).then(d => d.subscribers.find(s => normalizeEmail(s.email) === normalizeEmail(email)) ?? null, () => undefined)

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
    const done = () => say(`${s.email} is erased`)
    try { await ask(`/api/subscribers/${s.id}`, undefined, 'DELETE'); done() } catch (err) { if (unsure(err) && await look(s.email) === null) done(); else say(why(err), true) }
    load()
  }

  async function unsubscribe(s: Subscriber) {
    const done = () => say(`${s.email} won’t get any more issues`)
    try { await ask(`/api/subscribers/${s.id}`, { status: 'unsubscribed' }, 'PATCH'); done() } catch (err) { if (unsure(err) && (await look(s.email))?.status === 'unsubscribed') done(); else say(why(err), true) }
    load()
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
                    <summary><b>{s.email}</b><span>{s.name}</span><span className="people-how">{s.language === 'zh' ? '中文' : 'English'}, {s.frequency === 'weekly' ? 'weekly' : 'daily'}</span><em data-status={s.status === 'active' && s.refusedAt ? 'refused' : s.status}>{s.status === 'active' && s.refusedAt ? `Refused, last tried ${stamp(s.refusedAt)}` : STATUS[s.status] ?? s.status}</em></summary>
                    <div>
                      <p>Joined {stamp(s.createdAt)}{s.consentSource ? `, ${SOURCE[s.consentSource] ?? s.consentSource}` : ''}.{s.confirmedAt ? ` Confirmed ${stamp(s.confirmedAt)}.` : ''}</p>
                      {s.status === 'active' && s.refusedAt && <p>The mail service refused this address, so new issues aren’t sent to it. If it has a typo, unsubscribe it here and add the right one above.</p>}
                      {s.status === 'active' || s.status === 'pending' ? <p>If they asked you to stop, unsubscribe them. The record stays, and it’s what keeps them off if they turn up in an import.</p>
                        : <p>They don’t get anything. This record is what keeps them off the list.</p>}
                      <p>Erasing removes the record too. What’s left is a code that can’t be turned back into an address, and it keeps them out of an import. Do it only when they ask you to delete their details.</p>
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
    const done = () => { setEmail(''); setName(''); setState('done'); setTimeout(() => setState('idle'), 2200); onDone() }
    try { await ask('/api/subscribers', { email, name, language: zh ? 'zh' : 'en', frequency }); done() }
    catch (err) { if (unsure(err) && (await look(email))?.status === 'active') done(); else { setState('idle'); setWrong(why(err)) } }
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

const people = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'person' : 'people'}`
type Would = { mail: number; off: number; here: number; invalid: number; erased?: number }
interface Picked extends Sheet, Would { name: string; bytes: Uint8Array; /** What the owner answered about a column of dates. */ said: Record<string, boolean> }

/** What a file would do, before it does anything. */
function Check({ file: f, busy, reading, onSay, onYes, onNo }: { file: Picked; busy: boolean; reading: boolean; onSay: (column: string, left: boolean) => void; onYes: () => void; onNo: () => void }) {
  const add = f.broken ? 0 : f.mail + f.off, box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div className="check" ref={box} tabIndex={-1} role="group" aria-labelledby="check-h">
      <h3 id="check-h">{f.broken ? 'This file can’t be read to the end' : `${f.mail.toLocaleString('en-CA')} will get mail, ${f.off.toLocaleString('en-CA')} won’t`}</h3>
      <p>{f.broken ? `Nothing was saved. Fix ${f.name} and pick it again.` : `From ${f.name}. Nothing is saved yet.`}{add > 0 && f.off > 0 && ' The ones who won’t get mail left, bounced or never confirmed, going by the file. They’re saved that way, which keeps them off.'}</p>
      {!f.broken && f.here > 0 && <p>{people(f.here)} {f.here === 1 ? 'is' : 'are'} here already and {f.here === 1 ? 'stays' : 'stay'} as they are.</p>}
      {!f.broken && !!f.erased && <p>{people(f.erased)} in it {f.erased === 1 ? 'was' : 'were'} erased here, so {f.erased === 1 ? 'that row is' : 'those rows are'} left out.</p>}
      {!f.broken && f.invalid > 0 && <p>{f.invalid.toLocaleString('en-CA')} {f.invalid === 1 ? 'row is a repeat or has' : 'rows are repeats or have'} an address that doesn’t work.</p>}
      {!f.broken && f.mail > 0 && f.rows.every(r => r.frequency === 'weekly') && <p>Everyone comes in as a weekly reader, so they only get the issue of your weekly day. For every issue, add a column named “frequency” with “daily” in it and pick the file again.</p>}
      {!f.broken && f.ask.map(a => (
        <div key={a.name}>
          <p><b>{a.name.trim() || 'A column with no heading'}</b> has a date for {people(a.people)}. Is that when they left?</p>
          <div className="row"><button type="button" className="btn" disabled={busy || reading} onClick={() => onSay(a.name, true)}>Yes, they left</button><button type="button" className="btn" disabled={busy || reading} onClick={() => onSay(a.name, false)}>No, it’s something else</button></div>
        </div>
      ))}
      {!f.broken && f.unused.length > 0 && <>
        <p>These columns weren’t used:</p>
        <ul className="check-cols">{f.few.map((c, i) => <li key={i}><b>{c.name}</b>: {c.values.join(', ')}</li>)}{f.unused.length > f.few.length && <li>{f.few.length ? 'And ' : ''}{f.unused.filter(n => !f.few.some(c => c.name === n)).join(', ')}</li>}</ul>
        <p>If one of them says who has left, those people would still get mail. To keep them off, open the file, rename that column “unsubscribed”, put “yes” beside everyone who left and nothing beside the others, and pick it again.</p>
      </>}
      {f.problems.length > 0 && <ul role="alert">{f.problems.slice(0, 5).map(p => <li key={p}>{p}</li>)}{f.problems.length > 5 && <li>And {f.problems.length - 5} more like these.</li>}</ul>}
      <div className="row">
        {add > 0 && <button type="button" className="btn btn--sun" disabled={busy || reading || f.ask.length > 0} onClick={onYes}>{busy ? 'Importing' : f.ask.length > 0 ? 'Answer that first' : `Import ${people(add)}`}</button>}
        <button type="button" className="btn btn--line" disabled={busy} onClick={onNo}>{add > 0 ? 'Don’t import' : 'Close'}</button>
      </div>
    </div>
  )
}

/** Things done to the whole list. Kept at the bottom, away from everyday taps. */
function List({ active, onDone }: { active: number; onDone: () => void }) {
  const [busy, setBusy] = useState(''), [picked, setPicked] = useState<Picked | null>(null)
  const check = (rows: Sheet['rows']) => ask<Would>('/api/subscribers/import', { rows, check: true })
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy('read'); setPicked(null)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer()), sheet = await openSheet(bytes)
      if (!sheet.rows.length) throw new Error('No email column in that file. The first row has to name the columns, and one has to be "email".')
      setPicked({ ...sheet, name: file.name, bytes, said: {}, ...await check(sheet.rows) })
    } catch (err) { say(why(err), true) } finally { setBusy(''); e.target.value = '' }
  }
  async function tell(column: string, left: boolean) {
    setBusy('read')
    try {
      const said = { ...picked!.said, [column]: left }, sheet = await openSheet(picked!.bytes, said), would = await check(sheet.rows)
      setPicked(p => p && { ...p, ...sheet, said, ...would })
    } catch (err) { say(why(err), true) } finally { setBusy('') }
  }
  async function bring() {
    setBusy('import')
    try { const r = await ask<{ inserted: number }>('/api/subscribers/import', { rows: picked!.rows }); setPicked(null); say(`Added ${people(r.inserted)}`); onDone() }
    catch (err) {
      // Part of it may be in. Count again, so the question on screen is about what is left.
      const left = unsure(err) ? await check(picked!.rows).catch(() => null) : null
      if (left && !left.mail && !left.off) { setPicked(null); say(LOST) } else { if (left) setPicked({ ...picked!, erased: undefined, ...left }); say(why(err), true) }
      onDone()
    } finally { setBusy('') }
  }
  async function archive() {
    setBusy('archive')
    try { const r = await ask<{ archived: number }>('/api/subscribers/archive-all', {}); say(`${readers(r.archived)} archived`) }
    catch (err) { if (unsure(err) && await ask<Data>('/api/subscribers?limit=1').then(d => !d.byStatus.active, () => false)) say(LOST); else say(why(err), true) }
    onDone(); setBusy('')
  }
  return (
    <section className="whole">
      <h2>The whole list</h2>
      <div className="row">
        <a className="btn" href="/api/subscribers/export" download="subscribers.csv">Download as a spreadsheet</a>
        <label className="btn" aria-disabled={busy !== '' || undefined}>{busy === 'read' ? 'Reading it' : 'Import a spreadsheet'}<input className="sr" type="file" accept=".csv,text/csv" disabled={busy !== ''} onChange={pick} /></label>
      </div>
      {picked && <Check file={picked} busy={busy === 'import'} reading={busy === 'read'} onSay={tell} onYes={bring} onNo={() => setPicked(null)} />}
      <p>An import never changes anyone already here and leaves out anyone you erased, so it can’t put back someone who left.</p>
      {active > 0 && (
        <details>
          <summary>Stop sending to everyone</summary>
          <div><p>Archives all {active}. Nothing is erased, but each of them has to sign up again to get another issue. To pause instead, turn off sending in Schedule.</p><Hold disabled={busy !== ''} holding="Keep holding to archive" onConfirm={archive}>Hold to archive {readers(active)}</Hold></div>
        </details>
      )}
    </section>
  )
}
