'use client'

import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { COPY, SKY, dateText, type Lang } from '@/lib/copy'
import { choose, excerpt, fold, instead, loadIndex, matcher, pieces, unbroken, type Index } from '@/lib/find'
import { addDays } from '@/lib/run'
import type { Cover } from '@/lib/covers'
import { kept } from '@/lib/kept'
import Glide from '../kit/Glide'
import { still } from '../kit/motion'
import Search from '../kit/Search'
import Sheet from './Sheet'
import type { SkyFacts } from './Sky'

export interface Entry { slug: string; href: string; date: string; kind: 'daily' | 'long'; title: string; text: string; lang?: 'en'; terms: string; figure: string | null; label: string | null; cover: Cover | null; sky: SkyFacts }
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

/** `clock` moves the skies, so it is there only while there are skies. It sits under the search, and beside the title where there is room. */
export default function Archive({ lang, entries, clock }: { lang: Lang; entries: Entry[]; clock?: ReactNode }) {
  const t = COPY[lang].archive
  const [q, setQ] = useState(''), [show, setShow] = useState<Show>('all'), [view, setView] = useState<View>('list'), [mine, setMine] = useState<string[]>([])
  const [full, setFull] = useState<Index | null>(null), [short, setShort] = useState(false), [read, setRead] = useState(false)
  const late = useDeferredValue(q)
  useEffect(() => {
    setMine(kept())
    const s = new URLSearchParams(window.location.search)
    if (s.get('q')) setQ(s.get('q')!.slice(0, 80))
    if (s.get('view') === 'wall') setView('wall')
    const only = s.get('show')
    if (only === 'daily' || only === 'long' || only === 'kept') setShow(only)
    setRead(true)
  }, [])
  // The address remembers the search, the filter and the view, so Back from an issue comes back to the same list. The switch to the other language carries them too.
  useEffect(() => {
    if (!read) return
    const u = new URL(window.location.href), twin = document.querySelector<HTMLAnchorElement>('.head-nav a[lang]')
    for (const [k, v] of [['q', q.trim()], ['show', show === 'all' ? '' : show], ['view', view === 'wall' ? 'wall' : '']]) if (v) u.searchParams.set(k, v); else u.searchParams.delete(k)
    if (twin) twin.search = u.search
    const id = setTimeout(() => {
      if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u)
    }, 200)
    return () => clearTimeout(id)
  }, [read, q, show, view])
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
  const change = (v: View) => shuffle(() => setView(v))
  let month = ''
  const whole = show === 'all' && !words.length
  return (
    <>
      <div className="arch-tools js">
        <Search value={q} onChange={setQ} label={t.searchLabel} text={t.search} clear={t.clear} />
        <Glide<Show> label={t.title} value={show} onChange={v => shuffle(() => { if (v === 'kept') setMine(kept()); setShow(v) })} options={[{ value: 'all', label: t.all }, { value: 'daily', label: t.daily }, { value: 'long', label: t.long }, { value: 'kept', label: t.kept }]} />
        <Glide<View> label={t.view} value={view} onChange={change} options={[{ value: 'list', label: t.list }, { value: 'wall', label: t.wall }]} />
        <p role="status">{t.count(found.length)}</p>
      </div>
      {short && typing && <p className="arch-short" role="status">{t.partly} <button type="button" className="link" onClick={load}>{t.again}</button></p>}
      <div className="arch-clock js" hidden={view === 'list' || !found.length}>{clock}</div>
      {found.length === 0 ? (
        <div className="arch-none"><p className="arch-none-h">{show === 'kept' && !words.length ? t.kept : words.length ? COPY[lang].find.none(late.trim()) : t.none}</p><p>{show === 'kept' && !words.length ? t.noneKept : t.noneBody}</p>{words.length > 0 && show === 'all' && full && <p className="find-other">{COPY[lang].find.instead} {instead(full).map(o => <button key={o} type="button" className="btn btn--line" onClick={() => setQ(o)}>{o}</button>)}</p>}</div>
      ) : view === 'wall' ? (
        <Wall entries={found} lang={lang} whole={whole} />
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

/** Month by month. Seen whole, the newest sheet is the biggest and a long silence says how long it was. Where a month is one short of full rows, its first sheet takes two places (`data-fill`: at how many columns). */
function Wall({ entries, lang, whole }: { entries: Entry[]; lang: Lang; whole: boolean }) {
  const months: Entry[][] = []
  for (const e of entries) {
    if (months.at(-1)?.[0].date.slice(0, 7) === e.date.slice(0, 7)) months.at(-1)!.push(e)
    else months.push([e])
  }
  const day = (d: string, year = true) => dateText(d, lang, { month: 'long', day: 'numeric', ...(year && { year: 'numeric' }) })
  return months.map((m, i) => {
    const after = months[i - 1]?.at(-1)?.date, quiet = whole && after && addDays(m[0].date, 35) < after
    return (
      <section key={m[0].date.slice(0, 7)} className="wall-month" style={{ ['--k' as string]: m.length + (whole && !i ? 3 : 0) }}>
        {quiet && <p className="wall-gap"><span>{SKY[lang].gap(day(addDays(m[0].date, 1), m[0].date.slice(0, 4) !== after.slice(0, 4)), day(addDays(after, -1)))}</span></p>}
        <h2><span>{dateText(m[0].date, lang, { month: 'long', year: 'numeric' })}</span><small>{COPY[lang].archive.count(m.length)}</small></h2>
        <ol className="wall" data-whole={whole && !i ? '' : undefined} data-fill={whole && i ? [2, 3, 4, 5, 6].filter(c => (m.length + 1) % c === 0).join(' ') || undefined : undefined}>{m.map((e, k) => { const lead = whole && !i && !k; return <li key={e.slug} data-lead={lead || undefined} style={{ ['--vt' as string]: `s-${e.slug}` }}><Sheet entry={e} lang={lang} lead={lead} /></li> })}</ol>
      </section>
    )
  })
}
