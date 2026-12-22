'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Index } from '@/app/search.json/route'
import { COPY, at, dateText, type Lang } from '@/lib/copy'

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’']/g, '')
let loaded: Promise<{ en: Index; zh: Index }> | null = null
const load = () => (loaded ??= fetch('/search.json').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() }).catch(err => { loaded = null; throw err }))

/** Search from any page: the button in the bar, the / key, or Ctrl K. With no script the button is a link to the archive. */
export default function Finder({ lang }: { lang: Lang }) {
  const t = COPY[lang].find
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState(''), [index, setIndex] = useState<Index | null>(null), [failed, setFailed] = useState(false), [on, setOn] = useState(0)

  function open() {
    if (dialog.current?.open) return
    dialog.current?.showModal(); input.current?.select(); setFailed(false)
    load().then(d => setIndex(d[lang])).catch(() => setFailed(true))
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')
      if ((e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); open() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const { issues, words } = useMemo(() => {
    if (!index) return { issues: [], words: [] }
    const ask = fold(q).split(/\s+/).filter(Boolean)
    if (!ask.length) return { issues: index.issues.slice(0, 5), words: [] }
    const hit = (s: string) => { const h = fold(s); return ask.every(w => h.includes(w)) }
    return {
      issues: index.issues.filter(i => hit(`${i.title} ${i.more} ${i.figure ?? ''} ${dateText(i.date, lang)}`)).slice(0, 8),
      words: index.words.filter(w => hit(`${w.term} ${w.meaning}`)).sort((a, b) => Number(hit(b.term)) - Number(hit(a.term))).slice(0, 5),
    }
  }, [index, q, lang])
  const total = issues.length + words.length, at_ = Math.min(on, Math.max(0, total - 1))

  function keys(e: React.KeyboardEvent) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (step && total) {
      e.preventDefault()
      const next = (at_ + step + total) % total
      setOn(next); list.current?.querySelectorAll('a')[next]?.scrollIntoView({ block: 'nearest' })
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); list.current?.querySelectorAll('a')[at_]?.click() }
  }
  const row = (n: number) => ({ id: `find-${n}`, role: 'option', tabIndex: -1, 'aria-selected': n === at_, onPointerMove: () => setOn(n) }) as const

  return (
    <>
      <a className="head-find" href={at(lang, '/issues')} onClick={e => { if (!e.metaKey && !e.ctrlKey) { e.preventDefault(); open() } }}>
        <svg viewBox="0 0 20 20" width="19" height="19" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M12.8 12.8 18 18" stroke="currentColor" strokeWidth="2.6" /></svg>
        <span className="sr">{t.button}</span>
      </a>
      <dialog ref={dialog} className="find" aria-label={t.label} onClick={e => { if (e.target === dialog.current) dialog.current?.close() }} onClose={() => { setQ(''); setOn(0) }}>
        <div className="find-in">
          <div className="find-top">
            <input ref={input} type="text" role="combobox" aria-label={t.label} aria-expanded={total > 0} aria-controls="find-list" aria-activedescendant={total ? `find-${at_}` : undefined} aria-autocomplete="list"
              value={q} placeholder={t.hint} enterKeyHint="go" autoComplete="off" spellCheck={false} onChange={e => { setQ(e.target.value); setOn(0) }} onKeyDown={keys} />
            <button type="button" onClick={() => dialog.current?.close()}>{t.close}</button>
          </div>
          <div id="find-list" ref={list} className="find-list" role="listbox" aria-label={t.label}>
            {issues.length > 0 && <div role="group" aria-label={q ? t.issues : t.latest}><p aria-hidden="true">{q ? t.issues : t.latest}</p>{issues.map((i, n) => <a key={i.href} href={i.href} {...row(n)}><time>{dateText(i.date, lang, { month: 'short', day: 'numeric' })}</time><strong>{i.title}</strong>{i.figure && <span>{i.figure}</span>}</a>)}</div>}
            {words.length > 0 && <div role="group" aria-label={t.words}><p aria-hidden="true">{t.words}</p>{words.map((w, n) => <a key={w.term} href={w.href} className="find-word" {...row(issues.length + n)}><strong>{w.term}</strong><span>{w.meaning}</span></a>)}</div>}
          </div>
          <p className="find-say" role="status">{failed ? t.fail : index && q && !total ? t.none : ''}{(failed || (index && q && !total)) && <> <a href={at(lang, '/issues')}>{t.all}</a></>}</p>
          <p className="find-keys">{t.keys}</p>
        </div>
      </dialog>
    </>
  )
}
