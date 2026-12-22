'use client'

import { useEffect, useState } from 'react'
import Progress from '../kit/Progress'
import Skeleton from '../kit/Skeleton'
import Switch from '../kit/Switch'
import { EDITABLE_SETTINGS } from '@/lib/settings'
import { ask, AskError, LOST, unsure, why } from './ask'
import { say } from './Say'

const FIELDS: { key: string; label: string; help: string; type?: string; long?: boolean }[] = [
  { key: 'newsletter_name', label: 'Newsletter name', help: 'Shown at the top of every email.' },
  { key: 'from_name', label: 'From name', help: 'The name readers see in their inbox.' },
  { key: 'from_email', label: 'From address', type: 'email', help: 'Has to be on the domain you verified in Resend.' },
  { key: 'owner_email', label: 'Your inbox', type: 'email', help: 'Previews, test sends and failure alerts go here. Readers never see it.' },
  { key: 'reply_to', label: 'Reply address', type: 'email', help: 'Where a reader’s reply goes. Emails only invite replies when this is filled in.' },
  { key: 'mailing_address', label: 'Mailing address', long: true, help: 'Printed at the bottom of every email. The law asks for one. Use a PO box or a mailbox service, never your home.' },
]
const KEYS = [...FIELDS.map(f => f.key), 'double_opt_in']
type Values = Record<string, string>

export default function Settings() {
  /** What the server had when it was last asked. Only what differs from it is saved, so an old tab puts nothing back. */
  const [real, setReal] = useState<Values>({})
  const [values, setValues] = useState<Record<string, string> | null>(null), [error, setError] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle'), [wrong, setWrong] = useState<{ key: string; text: string } | null>(null)
  useEffect(() => {
    ask<Values>('/api/settings').then(v => { setReal(v); setValues(v) }).catch(err => setError(why(err)))
  }, [])
  useEffect(() => { if (values && window.location.hash) document.getElementById(window.location.hash.slice(1))?.focus() }, [!!values]) // eslint-disable-line react-hooks/exhaustive-deps

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!values) return
    setState('busy'); setWrong(null)
    const changed = KEYS.filter(k => (values[k] ?? '') !== (real[k] ?? ''))
    /** Show what the server has now, and leave what is still being typed. */
    const reload = async (mine: string[]) => {
      const now = await ask<Values>('/api/settings').catch(() => null)
      if (now) { setReal(now); setValues(v => ({ ...now, ...Object.fromEntries(KEYS.filter(k => mine.includes(k) || v?.[k] !== values[k]).map(k => [k, v?.[k] ?? ''])) })) }
      return now
    }
    const done = () => { setState('done'); setTimeout(() => setState('idle'), 2500) }
    try {
      await ask('/api/settings', Object.fromEntries(changed.map(k => [k, values[k]])))
      if (!await reload([])) setReal({ ...real, ...values })
      done()
    } catch (err) {
      const now = unsure(err) ? await reload(changed) : null
      if (now && changed.every(k => EDITABLE_SETTINGS[k](values[k]) === (now[k] ?? ''))) { setValues(v => ({ ...v, ...Object.fromEntries(changed.map(k => [k, now[k]])) })); done(); say(LOST); return }
      setState('idle')
      if (unsure(err) && !now) { say('No answer came back, so this may be saved or not. Press Save settings again.', true); return }
      const key = err instanceof AskError && typeof err.data.key === 'string' ? err.data.key : ''
      if (key) { setWrong({ key, text: why(err) }); document.getElementById(key)?.focus() } else say(`Not saved. ${why(err)}`, true)
    }
  }
  const set = (key: string, value: string) => setValues(v => ({ ...v, [key]: value }))

  return (
    <>
      <h1 className="desk-h">Settings</h1>
      {error ? <p className="now-line">{error} <button type="button" className="link" onClick={() => window.location.reload()}>Try again</button></p> : (
        <Skeleton ready={!!values} rows={6} height={84}>
          {values && (
            <form className="form" onSubmit={save} noValidate>
              {FIELDS.map(f => (
                <div key={f.key} className="f">
                  <label htmlFor={f.key}>{f.label}</label>
                  {f.long
                    ? <textarea id={f.key} rows={2} value={values[f.key] ?? ''} onChange={e => set(f.key, e.target.value)} aria-describedby={`${f.key}-h`} aria-invalid={wrong?.key === f.key || undefined} />
                    : <input id={f.key} type={f.type ?? 'text'} autoComplete="off" value={values[f.key] ?? ''} onChange={e => set(f.key, e.target.value)} aria-describedby={`${f.key}-h`} aria-invalid={wrong?.key === f.key || undefined} />}
                  <p id={`${f.key}-h`}>{wrong?.key === f.key ? <strong className="field-error">{wrong.text}. </strong> : null}{f.help}</p>
                </div>
              ))}
              <div className="f">
                <Switch label="Ask new readers to confirm by email" checked={values.double_opt_in === 'true'} onChange={on => set('double_opt_in', on ? 'true' : 'false')} />
                <p>They only join the list after pressing a link. Fewer people finish signing up, but nobody can add someone else’s address.</p>
              </div>
              <div className="form-end"><Progress type="submit" className="btn--sun" state={state} busy="Saving" done="Saved">Save settings</Progress></div>
            </form>
          )}
        </Skeleton>
      )}
    </>
  )
}
