'use client'

import { useEffect, useState } from 'react'

type Note = { id: number; text: string; bad: boolean }
let tell: ((n: Note) => void) | null = null
let early: Note | null = null // said while the page was still starting
let count = 0

/** Say what just happened, at the bottom of the screen and to screen readers. Failures stay until dismissed. */
export function say(text: string, bad = false) {
  const note = { id: ++count, text, bad }
  if (tell) tell(note); else early = note
}

export default function Say() {
  const [note, setNote] = useState<Note | null>(null)
  useEffect(() => { tell = setNote; if (early) { setNote(early); early = null } return () => { tell = null } }, [])
  useEffect(() => { if (!note || note.bad) return; const t = setTimeout(() => setNote(null), Math.max(5000, note.text.length * 60)); return () => clearTimeout(t) }, [note])
  return (
    <div className="say" role={note?.bad ? 'alert' : 'status'}>
      {note && <p key={note.id} data-bad={note.bad || undefined}><span>{note.text}</span><button type="button" className="link" onClick={() => setNote(null)}>Close</button></p>}
    </div>
  )
}
