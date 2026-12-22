'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { still } from '../kit/motion'

/** The block under the links follows the pointer or the focus, and goes home to the current page. */
export default function GlideNav({ children }: { children: ReactNode }) {
  const nav = useRef<HTMLElement>(null), pill = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const n = nav.current!, p = pill.current!
    let shown = false
    const go = (a: Element | null) => {
      if (!(a instanceof HTMLElement)) { p.style.opacity = '0'; shown = false; return }
      p.style.transitionDuration = shown && !still(p) ? '' : '0s'
      p.style.cssText += `;left:${a.offsetLeft}px;width:${a.offsetWidth}px;opacity:1`
      p.dataset.current = String(a.hasAttribute('aria-current'))
      shown = true
    }
    const rest = () => go(n.querySelector('[aria-current]'))
    const over = (e: Event) => { const a = (e.target as Element).closest('a'); if (a) go(a) }
    rest()
    // On the front page the bar stays out of the way until the picture has gone by.
    const head = n.closest<HTMLElement>('.head--front'), top = document.querySelector('.sun-edge')
    const past = head && top ? new IntersectionObserver(([e]) => { if (e.isIntersecting) delete head.dataset.past; else head.dataset.past = '' }) : null
    if (past) past.observe(top!)
    // The form has a button of its own. The one in the bar waits until that one is gone.
    const form = document.querySelector('.sun-form'), sub = head && form ? new IntersectionObserver(([e]) => { if (e.isIntersecting) delete head.dataset.sub; else head.dataset.sub = '' }) : null
    if (sub) sub.observe(form!)
    n.addEventListener('pointerover', over); n.addEventListener('focusin', over); n.addEventListener('pointerleave', rest); n.addEventListener('focusout', rest)
    return () => { past?.disconnect(); sub?.disconnect(); n.removeEventListener('pointerover', over); n.removeEventListener('focusin', over); n.removeEventListener('pointerleave', rest); n.removeEventListener('focusout', rest) }
  }, [])
  return <nav ref={nav} className="head-nav" aria-label="Main"><span ref={pill} className="head-pill" aria-hidden="true" />{children}</nav>
}
