'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { COPY, at, dateText, type Lang } from '@/lib/copy'
import { instead, loadIndex, pieces, search, type Index } from '@/lib/find'

/** Search from any page: the button in the bar, the / key, or Ctrl K. With no script the button is a link to the archive. */
export default function Finder({ lang }: { lang: Lang }) {
  const t = COPY[lang].find
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null)
  const early = useRef(false)
  const [q, setQ] = useState(''), [index, setIndex] = useState<Index | null>(null), [failed, setFailed] = useState(false), [on, setOn] = useState(0)

  function open() {
    if (dialog.current?.open) return
    dialog.current?.showModal(); input.current?.select(); setFailed(false); early.current = false
    loadIndex(lang).then(setIndex).catch(() => setFailed(true))
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')
      if ((e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); open() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  const { asked, issues, words, others, found } = useMemo(() => {
    if (!index) return { asked: [], issues: [], words: [], others: [], found: 0 }
    if (!q.trim()) return { asked: [], issues: index.issues.slice(0, 5).map(i => ({ ...i, line: null })), words: [], others: [], found: 0 }
    const r = search(index, q, lang, d => dateText(d, lang))
    return { asked: r.words, issues: r.issues.slice(0, 8), words: r.terms, others: r.issues.length + r.terms.length ? [] : instead(index), found: r.issues.length }
  }, [index, q, lang])
  // Past the eighth, the archive shows them all under the same words. That row is one of the list, so the arrows reach it too.
  const rows = issues.length + Number(found > issues.length), total = rows + words.length, at_ = Math.min(on, Math.max(0, total - 1))

  // Enter pressed while the list was still on its way opens the first result once it is here.
  useEffect(() => { if (index && early.current) { early.current = false; if (q.trim()) list.current?.querySelector('a')?.click() } }, [index]) // eslint-disable-line react-hooks/exhaustive-deps

  function keys(e: React.KeyboardEvent) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (step && total) {
      e.preventDefault()
      const next = (at_ + step + total) % total
      setOn(next); list.current?.querySelectorAll('a')[next]?.scrollIntoView({ block: 'nearest' })
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (index) list.current?.querySelectorAll('a')[at_]?.click(); else early.current = true }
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
            {issues.length > 0 && <div role="group" aria-label={q ? t.issues : t.latest}><p aria-hidden="true">{found ? COPY[lang].archive.count(found) : t.latest}</p>{issues.map((i, n) => <a key={i.href} href={i.href} {...row(n)}><time>{dateText(i.date, lang, { month: 'short', day: 'numeric' })}</time><strong>{i.title}</strong>{i.figure && <span>{i.figure}</span>}{i.line && <small>{pieces(i.line, asked).map((p, k) => k % 2 ? <mark key={k}>{p}</mark> : p)}</small>}</a>)}{rows > issues.length && <a href={`${at(lang, '/issues')}?q=${encodeURIComponent(q.trim())}`} className="find-rest" {...row(issues.length)}>{t.rest(found)}</a>}</div>}
            {words.length > 0 && <div role="group" aria-label={t.words}><p aria-hidden="true">{t.words}</p>{words.map((w, n) => <a key={w.term} href={w.href} className="find-word" {...row(rows + n)}><strong>{w.term}</strong><span>{w.meaning}</span></a>)}</div>}
          </div>
          <p className="find-say" role="status">{failed ? t.fail : !index ? t.wait : q.trim() && !total ? t.none(q.trim()) : ''}{failed && <> <a href={at(lang, '/issues')}>{t.all}</a></>}</p>
          {others.length > 0 && <p className="find-other">{t.instead} {others.map(o => <button key={o} type="button" className="btn btn--line" onClick={() => { setQ(o); setOn(0); input.current?.focus() }}>{o}</button>)}</p>}
          <p className="find-keys">{t.keys}</p>
        </div>
      </dialog>
    </>
  )
}
