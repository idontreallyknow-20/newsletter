'use client'

import { useState } from 'react'
import Hold from '../kit/Hold'
import { ask, readers, why } from './ask'
import { say } from './Say'

export interface Got {
  id: number; status: string; counts: { queued: number; sending: number; sent: number; failed: number; skipped: number; unknown: number }
  missed: { email: string; language: string; status: string; error: string | null; attempts: number }[]
}

/** Who didn't get an issue, and a way to send to exactly them. */
export default function Missed({ got, onDone }: { got: Got; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const n = got.counts.queued + got.counts.sending + got.counts.failed
  if (!n && !got.counts.unknown) return null
  async function retry() {
    setBusy(true)
    try {
      const r = await ask<{ sentNow: number; missed: number; unknown: number }>('/api/send/retry', { id: got.id })
      say(r.missed ? `Sent to ${r.sentNow}. ${readers(r.missed)} still didn’t get it.` : r.sentNow ? `Sent to ${readers(r.sentNow)}.${r.unknown ? '' : ' Everyone has it now.'}` : 'Nobody was left to send to. Whoever missed it has left the list or has this text already.', r.missed > 0)
      onDone()
    } catch (err) { say(why(err), true) } finally { setBusy(false) }
  }
  return (
    <div className="missed">
      {n > 0 && (
        <>
          <Hold disabled={busy} holding="Keep holding to send" onConfirm={retry}>{busy ? 'Sending' : `Hold to send to the ${n} who missed it`}</Hold>
          <details>
            <summary>Who missed it, and why</summary>
            <ul>{got.missed.map((r, i) => <li key={`${r.email}-${i}`}><b>{r.email}</b><span>{r.error || 'Not tried yet'}</span></li>)}</ul>
          </details>
        </>
      )}
      {got.counts.unknown > 0 && <p className="when">We never heard back about {readers(got.counts.unknown)}. They may have it, so they aren’t sent it again.</p>}
    </div>
  )
}
