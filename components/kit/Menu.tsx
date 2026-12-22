'use client'

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

/** A menu that opens out of the button that asked for it, whichever side has room. */
export default function Menu({ label, children, className = '' }: { label: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false), [side, setSide] = useState('bottom left')
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null)
  const id = useId()
  const items = () => [...(list.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled)') ?? [])]

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function show(focus?: 'first' | 'last') {
    const r = button.current!.getBoundingClientRect(), h = list.current!.offsetHeight, w = list.current!.offsetWidth
    setSide(`${window.innerHeight - r.bottom < h + 16 && r.top > h + 16 ? 'top' : 'bottom'} ${r.left + w > document.documentElement.clientWidth - 12 ? 'right' : 'left'}`)
    setOpen(true)
    if (focus) requestAnimationFrame(() => (focus === 'first' ? items()[0] : items().at(-1))?.focus())
  }
  function keys(e: React.KeyboardEvent) {
    if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); button.current?.focus() }
    if (e.key === 'Tab') setOpen(false)
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    if (!open) { show(e.key === 'ArrowUp' ? 'last' : 'first'); return }
    const all = items(), i = all.indexOf(document.activeElement as HTMLElement)
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length
    all[n]?.focus()
  }
  return (
    <div ref={box} className={`k-menu ${className}`} onKeyDown={keys}>
      <button ref={button} type="button" className="btn btn--line" aria-expanded={open} aria-controls={id} onClick={() => (open ? setOpen(false) : show())}>{label}</button>
      <div ref={list} id={id} className="k-menu-list" data-open={open || undefined} data-side={side} inert={!open}>{children}</div>
    </div>
  )
}
