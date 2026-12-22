'use client'

import { useRef, useState } from 'react'

/** Starts as an icon the size of a button and opens into a field. It stays open while it holds text. */
export default function Search({ value, onChange, label, text, clear }: { value: string; onChange: (v: string) => void; label: string; text: string; clear: string }) {
  const [focus, setFocus] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const open = focus || value !== ''
  return (
    <div className="k-search" data-open={open || undefined} role="search" onClick={() => input.current?.focus()}>
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12.8 12.8 18 18" stroke="currentColor" strokeWidth="2.4" /></svg>
      <span className="k-search-hint" aria-hidden="true">{text}</span>
      <input ref={input} type="search" aria-label={label} value={value} enterKeyHint="search" autoComplete="off" spellCheck={false}
        onChange={e => onChange(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onKeyDown={e => { if (e.key === 'Escape') { if (value) onChange(''); else input.current?.blur() } }} />
      {value !== '' && <button type="button" onPointerDown={e => e.preventDefault()} onClick={() => { onChange(''); input.current?.focus() }}>{clear}</button>}
    </div>
  )
}
