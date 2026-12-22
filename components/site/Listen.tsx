'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { COPY, type Lang } from '@/lib/copy'
import { sentences } from '@/lib/frontpage'
import { still } from '../kit/motion'

interface Bit { el: HTMLElement; node: Text | null; start: number; text: string }
const SPEEDS = [1, 1.25, 1.5]

/** One spoken bit per sentence: Chrome stops long ones halfway. Each remembers where it sits on the page. */
function script(root: Element): Bit[] {
  return [...root.querySelectorAll<HTMLElement>('h1, .prose h2, .prose h3, .prose p, .prose li')].filter(el => !el.closest('.sources, .fin, .figure') && !(el.tagName === 'P' && el.parentElement?.tagName === 'LI')).flatMap(el => {
    const all = el.textContent ?? ''
    let from = 0
    return sentences(all).map(text => { const start = Math.max(0, all.indexOf(text, from)); from = start + text.length; return { el, node: null, start, text } })
  })
}

/** The words `from`..`to` of an element's text, across the bold and linked parts inside it. */
function range(el: HTMLElement, from: number, to: number): Range | null {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), r = document.createRange()
  let at = 0, open = false
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const len = n.textContent!.length
    if (!open && from < at + len) { r.setStart(n, from - at); open = true }
    if (open && to <= at + len) { r.setEnd(n, to - at); return r }
    at += len
  }
  return null
}

/** Reads the issue aloud with the voice already on the device. Nothing is sent anywhere. */
export default function Listen({ lang }: { lang: Lang }) {
  const t = COPY[lang].listen
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null), [state, setState] = useState<'off' | 'on' | 'paused'>('off'), [speed, setSpeed] = useState(1)
  const bits = useRef<Bit[]>([]), at = useRef(0), run = useRef(0), rate = useRef(1), play = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const pick = () => {
      const all = speechSynthesis.getVoices(), want = lang === 'zh' ? ['zh-CN', 'zh'] : ['en-CA', 'en-US', 'en-GB', 'en']
      const list = want.flatMap(w => all.filter(v => v.lang.replace('_', '-').startsWith(w)))
      setVoice(list.find(v => /natural|premium|enhanced|siri|google/i.test(v.name)) ?? list[0] ?? null)
    }
    pick(); speechSynthesis.addEventListener?.('voiceschanged', pick)
    const stop = () => { run.current++; speechSynthesis.cancel() }
    window.addEventListener('pagehide', stop)
    return () => { stop(); speechSynthesis.removeEventListener?.('voiceschanged', pick); window.removeEventListener('pagehide', stop) }
  }, [lang])

  const mark = useCallback((r: Range | null) => {
    if (typeof Highlight === 'undefined' || !CSS.highlights) return
    if (r) CSS.highlights.set('spoken', new Highlight(r)); else CSS.highlights.delete('spoken')
  }, [])

  const speak = useCallback(() => {
    const mine = ++run.current
    speechSynthesis.cancel()
    const next = () => {
      const b = bits.current[at.current]
      if (mine !== run.current) return
      if (!b) { mark(null); setState('off'); at.current = 0; return }
      const u = new SpeechSynthesisUtterance(b.text)
      u.voice = voice; u.lang = voice?.lang ?? (lang === 'zh' ? 'zh-CN' : 'en-CA'); u.rate = rate.current
      mark(range(b.el, b.start, b.start + b.text.length))
      const box = b.el.getBoundingClientRect()
      if (box.top < 80 || box.bottom > window.innerHeight - 120) b.el.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' })
      u.onend = () => { if (mine === run.current) { at.current++; next() } }
      u.onerror = e => { if (mine === run.current && e.error !== 'interrupted' && e.error !== 'canceled') { mark(null); setState('off') } }
      speechSynthesis.speak(u)
    }
    next()
  }, [voice, lang, mark])

  function toggle() {
    if (state === 'on') { run.current++; speechSynthesis.cancel(); setState('paused'); return } // pause() is broken on Android, so stop here and start this sentence again
    if (state === 'off') { bits.current = script(document.querySelector('.issue > article')!); at.current = 0 }
    setState('on'); speak()
  }
  function stop() { run.current++; speechSynthesis.cancel(); mark(null); at.current = 0; setState('off'); play.current?.focus() }
  function faster() { const n = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; setSpeed(n); rate.current = n; if (state === 'on') speak() }

  if (!voice) return null
  return (
    <>
      <button ref={play} type="button" className="btn btn--line" onClick={toggle}>
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">{state === 'on' ? <path d="M3 2h3.5v12H3zM9.5 2H13v12H9.5z" fill="currentColor" /> : <path d="M3 1.5 14 8 3 14.5z" fill="currentColor" />}</svg>
        {/* All three words are there, as wide as the longest, so the buttons beside it stay where they are. */}
        <span className="k-heart-text">{([['off', t.play], ['on', t.pause], ['paused', t.resume]] as const).map(([is, word]) => <span key={is} data-show={state === is || undefined} aria-hidden={state !== is}>{word}</span>)}</span>
      </button>
      {state !== 'off' && (
        <div className="aloud" role="group" aria-label={t.now}>
          <button type="button" onClick={toggle}>{state === 'on' ? t.pause : t.resume}</button>
          <button type="button" onClick={faster} aria-label={`${t.speed} ${speed}`}>{speed}x</button>
          <button type="button" onClick={stop}>{t.stop}</button>
        </div>
      )}
    </>
  )
}
