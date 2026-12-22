'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { COPY, dateText, type Lang } from '@/lib/copy'
import { asked, excerpt, fold, instead, loadIndex, matcher, pieces, type Index } from '@/lib/find'
import type { Moon } from '@/lib/moon'
import { kept } from '@/lib/kept'
import Glide from '../kit/Glide'
import { still } from '../kit/motion'
import Search from '../kit/Search'
import Sheet from './Sheet'

export interface Entry { slug: string; href: string; date: string; kind: 'daily' | 'long'; title: string; text: string; lang?: 'en'; terms: string; figure: string | null; sun: number; moon: Moon | null }
type Show = 'all' | 'daily' | 'long' | 'kept'
type View = 'wall' | 'list'

/** Every sheet slides from where it was to where it is now, in browsers that can. */
function shuffle(change: () => void) {
  if (!document.startViewTransition || still()) { change(); return }
  document.documentElement.dataset.shuffle = ''
  const t = document.startViewTransition(() => flushSync(change))
  t.ready.catch(() => {}) // skipped, because another one started or the page is leaving
  t.finished.catch(() => {}).finally(() => { delete document.documentElement.dataset.shuffle })
}

export default function Archive({ lang, entries }: { lang: Lang; entries: Entry[] }) {
  const t = COPY[lang].archive
  const [q, setQ] = useState(''), [show, setShow] = useState<Show>('all'), [view, setView] = useState<View>('wall'), [mine, setMine] = useState<string[]>([])
  const [full, setFull] = useState<Index | null>(null), [read, setRead] = useState(false)
  const late = useDeferredValue(q)
  useEffect(() => {
    setMine(kept())
    const s = new URLSearchParams(window.location.search)
    if (s.get('q')) setQ(s.get('q')!.slice(0, 80))
    if (s.get('view') === 'list') setView('list')
    const only = s.get('show')
    if (only === 'daily' || only === 'long' || only === 'kept') setShow(only)
    setRead(true)
  }, [])
  // The address remembers the search, the filter and the view, so Back from an issue comes back to the same list.
  useEffect(() => {
    if (!read) return
    const id = setTimeout(() => {
      const u = new URL(window.location.href)
      for (const [k, v] of [['q', q.trim()], ['show', show === 'all' ? '' : show], ['view', view === 'list' ? 'list' : '']]) if (v) u.searchParams.set(k, v); else u.searchParams.delete(k)
      if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u)
    }, 200)
    return () => clearTimeout(id)
  }, [read, q, show, view])
  // The full text arrives with the first letter typed. Until then titles, headings and summaries answer.
  const typing = q.trim() !== ''
  useEffect(() => { if (typing) loadIndex(lang).then(setFull).catch(() => {}) }, [typing, lang])
  const index = useMemo(() => {
    const text = new Map(full?.issues.map(i => [i.href, i.text]))
    return entries.map(e => ({ e, body: text.get(e.href) ?? e.text, hay: fold(`${e.title} ${e.text} ${e.terms} ${e.figure ?? ''} ${dateText(e.date, lang)} ${e.date} ${text.get(e.href) ?? ''}`) }))
  }, [entries, lang, full])
  const words = useMemo(() => asked(late), [late])
  const found = useMemo(() => {
    const hit = matcher(words)
    return index.filter(({ e, hay }) => (show === 'all' || (show === 'kept' ? mine.includes(e.slug) : e.kind === show)) && hit(hay)).map(({ e, body }) => ({ ...e, line: words.length ? excerpt(body, words, lang) : null }))
  }, [index, words, show, mine, lang])
  const change = (v: View) => shuffle(() => setView(v))
  let month = ''
  return (
    <>
      <div className="arch-tools">
        <Search value={q} onChange={setQ} label={t.searchLabel} text={t.search} clear={t.clear} />
        <Glide<Show> label={t.title} value={show} onChange={v => shuffle(() => { if (v === 'kept') setMine(kept()); setShow(v) })} options={[{ value: 'all', label: t.all }, { value: 'daily', label: t.daily }, { value: 'long', label: t.long }, { value: 'kept', label: t.kept }]} />
        <Glide<View> label={t.view} value={view} onChange={change} options={[{ value: 'wall', label: t.wall }, { value: 'list', label: t.list }]} />
        <p role="status">{t.count(found.length)}</p>
      </div>
      {found.length === 0 ? (
        <div className="arch-none"><p className="arch-none-h">{show === 'kept' && !words.length ? t.kept : words.length ? COPY[lang].find.none(late.trim()) : t.none}</p><p>{show === 'kept' && !words.length ? t.noneKept : t.noneBody}</p>{words.length > 0 && show === 'all' && full && <p className="find-other">{COPY[lang].find.instead} {instead(full).map(o => <button key={o} type="button" className="btn btn--line" onClick={() => setQ(o)}>{o}</button>)}</p>}</div>
      ) : view === 'wall' ? (
        <ol className="wall">{found.map(e => <li key={e.slug} style={{ ['--vt' as string]: `s-${e.slug}` }}><Sheet entry={e} lang={lang} /></li>)}</ol>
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
                  <span><strong>{e.title}</strong><span className="arch-text">{e.line ? pieces(e.line, words).map((p, k) => k % 2 ? <mark key={k}>{p}</mark> : p) : e.text}</span></span>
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
