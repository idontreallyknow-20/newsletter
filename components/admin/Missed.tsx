'use client'

import Link from 'next/link'
import { useState } from 'react'
import Hold from '../kit/Hold'
import { ask, readers, why } from './ask'
import { say } from './Say'

export interface Got {
  id: number; status: string; counts: { queued: number; sending: number; sent: number; failed: number; skipped: number; /** Never answered for, so they may have it. */ unknown: number; /** Part of failed: the address itself was refused. */ refused: number; /** Part of unknown: a run can still ask about these. */ asking: number }
  missed: { email: string; language: string; status: string; error: string | null; attempts: number }[]
}

/** Who didn't get an issue, and a way to send to exactly them. */
export default function Missed({ got, onDone }: { got: Got; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const { queued, sending, failed, unknown, refused, asking } = got.counts, n = queued + failed, maybe = unknown + sending, again = asking + sending
  if (!n && !maybe) return null
  async function retry() {
    setBusy(true)
    try {
      const r = await ask<{ sentNow: number; missed: number; unknown: number; older?: boolean }>('/api/send/retry', { id: got.id })
      const said = [r.sentNow || r.missed ? `Sent to ${readers(r.sentNow)}.` : '', r.missed ? `${readers(r.missed)} still didn’t get it.` : '', r.unknown ? `No answer came back about ${readers(r.unknown)}, so they may have it.` : r.sentNow && !r.missed ? 'Everyone has it now.' : '',
        r.older ? 'They got the same text as the others. What you changed since isn’t in it.' : ''].filter(Boolean).join(' ')
      say(said || 'Nobody was left to send to. Whoever missed it has left the list or has this text already.', r.missed + r.unknown > 0)
    } catch (err) { say(why(err), true) } finally { setBusy(false); onDone() }
  }
  return (
    <div className="missed">
      {n > 0 && (
        <>
          <Hold disabled={busy} holding="Keep holding to send" onConfirm={retry}>{busy ? 'Sending' : `Hold to send to the ${n} who missed it`}</Hold>
          {refused > 0 && <p className="when">The mail service refused {refused === 1 ? 'one address' : `${refused} addresses`}. Fix or remove {refused === 1 ? 'it' : 'them'} in <Link href="/subscribers">Readers</Link>.</p>}
          <details>
            <summary>Who missed it, and why</summary>
            <ul>{got.missed.map((r, i) => <li key={`${r.email}-${i}`}><b>{r.email}</b><span>{r.error || 'Not tried yet'}</span></li>)}</ul>
          </details>
        </>
      )}
      {maybe > 0 && <p className="when">We never heard back about {readers(maybe)}. They may have it{again ? ', and asking again can’t mail anyone twice.' : ', so they aren’t sent it again.'}</p>}
      {!n && again > 0 && <Hold disabled={busy} holding="Keep holding to ask" onConfirm={retry}>{busy ? 'Asking' : 'Hold to ask again'}</Hold>}
    </div>
  )
}
