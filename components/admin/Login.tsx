'use client'

import { useState } from 'react'
import Progress from '../kit/Progress'
import Switch from '../kit/Switch'

export default function Login({ from }: { from: string }) {
  const [password, setPassword] = useState(''), [remember, setRemember] = useState(true), [error, setError] = useState(''), [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState('busy'); setError('')
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password, remember }) })
      if (res.ok) { setState('done'); window.location.assign(from); return }
      const data = await res.json().catch(() => null)
      setError(data?.error ?? 'That didn’t work. Try again')
    } catch { setError('No connection. Check your internet and try again') }
    setState('idle')
  }
  return (
    <form className="form" onSubmit={submit}>
      <div className="f">
        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete="current-password" autoFocus required value={password} onChange={e => setPassword(e.target.value)} aria-invalid={!!error || undefined} aria-describedby="password-say" />
        <p id="password-say" role="alert">{error && <strong className="field-error">{error}.</strong>}</p>
      </div>
      <Switch label="Stay signed in for 30 days" checked={remember} onChange={setRemember} />
      <div className="form-end"><Progress type="submit" className="btn--sun" state={state} busy="Checking" done="Come in" disabled={!password}>Sign in</Progress></div>
    </form>
  )
}
