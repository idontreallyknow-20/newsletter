'use client'

import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { slow, still } from './motion'

const useBefore = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * One choice out of a few. The filled block slides from the old choice to the new
 * one, and real radio buttons underneath keep arrow keys and forms working.
 */
export default function Glide<T extends string>({ label, name, value, options, onChange, className = '' }: {
  label: string; name?: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string
}) {
  const id = useId()
  const box = useRef<HTMLFieldSetElement>(null), pill = useRef<HTMLSpanElement>(null)
  const from = useRef<DOMRect | null>(null)

  useBefore(() => {
    const el = box.current?.querySelector<HTMLElement>('label:has(input:checked)')
    const p = pill.current
    if (!el || !p) return
    const place = () => { p.style.cssText = `left:${el.offsetLeft}px;top:${el.offsetTop}px;width:${el.offsetWidth}px;height:${el.offsetHeight}px;opacity:1` }
    place()
    const now = p.getBoundingClientRect(), was = from.current
    if (was && !still(p) && (was.left !== now.left || was.top !== now.top) && p.animate) {
      p.animate([
        { transform: `translate(${was.left - now.left}px,${was.top - now.top}px) scaleX(${was.width / now.width})` },
        { transform: 'none' },
      ], { duration: 260 * slow(p), easing: 'cubic-bezier(.3,1.25,.4,1)' })
    }
    const seen = new ResizeObserver(place)
    seen.observe(el)
    return () => seen.disconnect()
  }, [value, options.length])

  return (
    <fieldset ref={box} className={`k-glide ${className}`}>
      <legend className="sr">{label}</legend>
      <span ref={pill} className="k-glide-pill" aria-hidden="true" />
      {options.map(o => (
        <label key={o.value} data-on={o.value === value || undefined}>
          <input type="radio" name={name ?? id} value={o.value} checked={o.value === value}
            onChange={() => { from.current = pill.current?.getBoundingClientRect() ?? null; onChange(o.value) }} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  )
}
