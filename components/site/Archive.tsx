'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { COPY, dateText, type Lang } from '@/lib/copy'
import type { Pictured } from '@/lib/photos'
import { choose, excerpt, fold, instead, loadIndex, matcher, pieces, unbroken, type Index } from '@/lib/find'
import { kept } from '@/lib/kept'
import Glide from '../kit/Glide'
import { still } from '../kit/motion'
import Search from '../kit/Search'

export interface Entry { slug: string; href: string; date: string; kind: 'daily' | 'long'; title: string; text: string; lang?: 'en'; terms: string; figure: string | null; pictured: Pictured }
type Show = 'all' | 'daily' | 'long' | 'kept'

/** Every row slides from where it was to where it is now, in browsers that can. */
function shuffle(change: () => void) {
  if (!document.startViewTransition || still()) { change(); return }
  document.documentElement.dataset.shuffle = ''
  const t = document.startViewTransition(() => flushSync(change))
  t.ready.catch(() => {}) // skipped, because another one started or the page is leaving
  t.finished.catch(() => {}).finally(() => { delete document.documentElement.dataset.shuffle })
}

export default function Archive({ lang, entries }: { lang: Lang; entries: Entry[] }) {
  const t = COPY[lang].archive
  const [q, setQ] = useState(''), [show, setShow] = useState<Show>('all'), [mine, setMine] = useState<string[]>([])
  const [full, setFull] = useState<Index | null>(null), [short, setShort] = useState(false), [read, setRead] = useState(false)
  const late = useDeferredValue(q)
  useEffect(() => {
    setMine(kept())
    const s = new URLSearchParams(window.location.search)
    if (s.get('q')) setQ(s.get('q')!.slice(0, 80))
    const only = s.get('show')
    if (only === 'daily' || only === 'long' || only === 'kept') setShow(only)
    setRead(true)
  }, [])
  // The address remembers the search and the filter, so Back from an issue comes back to the same list. The switch to the other language carries them too.
  useEffect(() => {
    if (!read) return
    const u = new URL(window.location.href), twin = document.querySelector<HTMLAnchorElement>('.head-nav a[lang]')
    for (const [k, v] of [['q', q.trim()], ['show', show === 'all' ? '' : show]]) if (v) u.searchParams.set(k, v); else u.searchParams.delete(k)
    if (twin) twin.search = u.search
    const id = setTimeout(() => {
      if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u)
    }, 200)
    return () => clearTimeout(id)
  }, [read, q, show])
  // The full text arrives with the first letter typed. Until then titles, headings and summaries answer.
  const typing = q.trim() !== ''
  function load() { setShort(false); loadIndex(lang).then(setFull).catch(() => setShort(true)) }
  useEffect(() => { if (typing) load() }, [typing, lang]) // eslint-disable-line react-hooks/exhaustive-deps
  const index = useMemo(() => {
    const text = new Map(full?.issues.map(i => [i.href, i.text]))
    return entries.map(e => ({ e, body: text.get(e.href) ?? e.text, hay: fold(`${e.title} ${e.text} ${e.terms} ${e.figure ?? ''} ${dateText(e.date, lang)} ${e.date} ${text.get(e.href) ?? ''}`) }))
  }, [entries, lang, full])
  const words = useMemo(() => choose(late, hit => index.some(i => hit(i.hay))), [late, index])
  const found = useMemo(() => {
    const hit = matcher(words)
    return index.filter(({ e, hay }) => (show === 'all' || (show === 'kept' ? mine.includes(e.slug) : e.kind === show)) && hit(hay)).map(({ e, body }) => ({ ...e, line: words.length ? excerpt(body, words, lang) : null }))
  }, [index, words, show, mine, lang])
  let month = ''
  return (
    <>
      <div className="arch-tools js">
        <Search value={q} onChange={setQ} label={t.searchLabel} text={t.search} clear={t.clear} />
        <Glide<Show> label={t.title} value={show} onChange={v => shuffle(() => { if (v === 'kept') setMine(kept()); setShow(v) })} options={[{ value: 'all', label: t.all }, { value: 'daily', label: t.daily }, { value: 'long', label: t.long }, { value: 'kept', label: t.kept }]} />
        <p role="status">{t.count(found.length)}</p>
      </div>
      {short && typing && <p className="arch-short" role="status">{t.partly} <button type="button" className="link" onClick={load}>{t.again}</button></p>}
      {found.length === 0 ? (
        <div className="arch-none"><p className="arch-none-h">{show === 'kept' && !words.length ? t.kept : words.length ? COPY[lang].find.none(late.trim()) : t.none}</p><p>{show === 'kept' && !words.length ? t.noneKept : t.noneBody}</p>{words.length > 0 && show === 'all' && full && <p className="find-other">{COPY[lang].find.instead} {instead(full).map(o => <button key={o} type="button" className="btn btn--line" onClick={() => setQ(o)}>{o}</button>)}</p>}</div>
      ) : (
        <ol className="arch">
          {found.map(e => {
            const m = dateText(e.date, lang, { month: 'long', year: 'numeric' }), fresh = m !== month
            month = m
            return (
              <li key={e.slug} data-kind={e.kind} style={{ ['--vt' as string]: `s-${e.slug}` }}>
                {fresh && <h2 className="arch-month">{m}</h2>}
                <a href={e.href} lang={e.lang}>
                  <time dateTime={e.date}>{Number(e.date.slice(8))}<span className="sr"> {m}</span></time>
                  <span><strong>{e.title}</strong><span className="arch-text">{e.line ? pieces(e.line, words).map((p, k) => k % 2 ? <mark key={k}>{unbroken(p)}</mark> : unbroken(p)) : unbroken(e.text)}</span></span>
                  {e.kind === 'long' && <span className="arch-kind">{COPY[lang].issue.long}</span>}
                </a>
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
}
