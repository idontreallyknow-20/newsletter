'use client'

import { useEffect, useRef, type ReactNode } from 'react'

/** The parts of an issue beside the text, with the one you are in marked. */
export default function Contents({ title, items }: { title: string; items: { id: string; text: ReactNode }[] }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const links = [...ref.current!.querySelectorAll('a')], parts = items.map(i => document.getElementById(i.id))
    const mark = () => {
      let now = 0 // the opening belongs to the first part
      parts.forEach((p, i) => { if (p && p.getBoundingClientRect().top < window.innerHeight * 0.4) now = i })
      links.forEach((a, i) => { if (i === now) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current') })
    }
    // A heading crossing the line is the only moment the answer changes.
    const seen = new IntersectionObserver(mark, { rootMargin: '0px 0px -60% 0px' })
    parts.forEach(p => p && seen.observe(p))
    return () => seen.disconnect()
  }, [items])
  return (
    <nav className="rail" ref={ref} aria-labelledby="rail-h">
      <h2 id="rail-h">{title}</h2>
      <ol>{items.map((i, k) => <li key={i.id}><a href={`#${i.id}`} aria-current={k ? undefined : 'location'}>{i.text}</a></li>)}</ol>
    </nav>
  )
}
