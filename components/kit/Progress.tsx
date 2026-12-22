'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'

/** A button that becomes its own progress bar, then its own answer. The width never jumps. */
export default function Progress({ state, children, busy, done, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  state: 'idle' | 'busy' | 'done'; children: ReactNode; busy: ReactNode; done: ReactNode
}) {
  return (
    <button {...rest} className={`btn k-progress ${className}`} data-state={state} aria-disabled={state !== 'idle' || undefined} onClick={e => { if (state !== 'idle') { e.preventDefault(); return } rest.onClick?.(e) }}>
      <span className="k-progress-bar" aria-hidden="true" />
      <span className="k-progress-text" aria-hidden={state !== 'idle' || undefined}>{children}</span>
      <span className="k-progress-text" aria-hidden={state !== 'busy' || undefined}>{busy}</span>
      <span className="k-progress-text" aria-hidden={state !== 'done' || undefined}>{done}</span>
    </button>
  )
}
