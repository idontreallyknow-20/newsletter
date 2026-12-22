'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { COPY, SKY, dateText, type Lang } from '@/lib/copy'
import { addDays } from '@/lib/run'
import { kept } from '@/lib/kept'
import Glide from '../kit/Glide'
import { still } from '../kit/motion'
import Search from '../kit/Search'
import Sheet from './Sheet'
import type { SkyFacts } from './Sky'

export interface Entry { slug: string; href: string; date: string; kind: 'daily' | 'long'; title: string; text: string; lang?: 'en'; terms: string; figure: string | null; sky: SkyFacts }
type Show = 'all' | 'daily' | 'long' | 'kept'
type View = 'wall' | 'list'

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’']/g, '')

/** Every sheet slides from where it was to where it is now, in browsers that can. */
function shuffle(change: () => void) {
  if (!document.startViewTransition || still()) { change(); return }
  document.documentElement.dataset.shuffle = ''
  document.startViewTransition(() => flushSync(change)).finished.finally(() => { delete document.documentElement.dataset.shuffle })
}

export default function Archive({ lang, entries }: { lang: Lang; entries: Entry[] }) {
  const t = COPY[lang].archive
  const [q, setQ] = useState(''), [show, setShow] = useState<Show>('all'), [view, setView] = useState<View>('wall'), [mine, setMine] = useState<string[]>([])
  const late = useDeferredValue(q)
  useEffect(() => {
    setMine(kept())
    const s = new URLSearchParams(window.location.search)
    if (s.get('q')) setQ(s.get('q')!.slice(0, 80))
    if (s.get('view') === 'list') setView('list')
  }, [])
  const index = useMemo(() => entries.map(e => ({ e, hay: fold(`${e.title} ${e.text} ${e.terms} ${e.figure ?? ''} ${dateText(e.date, lang)} ${e.date}`) })), [entries, lang])
  const words = fold(late).split(/\s+/).filter(Boolean)
  const found = index.filter(({ e, hay }) => (show === 'all' || (show === 'kept' ? mine.includes(e.slug) : e.kind === show)) && words.every(w => hay.includes(w))).map(x => x.e)
  const change = (v: View) => shuffle(() => {
    setView(v)
    // The address remembers it, so the back button comes back to the same view.
    const u = new URL(window.location.href)
    if (v === 'list') u.searchParams.set('view', 'list'); else u.searchParams.delete('view')
    window.history.replaceState(window.history.state, '', u)
  })
  let month = ''
  const whole = show === 'all' && !words.length
  return (
    <>
      <div className="arch-tools">
        <Search value={q} onChange={setQ} label={t.searchLabel} text={t.search} clear={t.clear} />
        <Glide<Show> label={t.title} value={show} onChange={v => shuffle(() => { if (v === 'kept') setMine(kept()); setShow(v) })} options={[{ value: 'all', label: t.all }, { value: 'daily', label: t.daily }, { value: 'long', label: t.long }, { value: 'kept', label: t.kept }]} />
        <Glide<View> label={t.view} value={view} onChange={change} options={[{ value: 'wall', label: t.wall }, { value: 'list', label: t.list }]} />
        <p role="status">{t.count(found.length)}</p>
      </div>
      {found.length === 0 ? (
        <div className="arch-none"><p className="arch-none-h">{show === 'kept' && !words.length ? t.kept : t.none}</p><p>{show === 'kept' && !words.length ? t.noneKept : t.noneBody}</p></div>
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
                  <span><strong>{e.title}</strong><span className="arch-text">{e.text}</span></span>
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

/** Month by month. Seen whole, the newest sheet is the biggest and a long silence says how long it was. */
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
      <section key={m[0].date.slice(0, 7)} className="wall-month">
        {quiet && <p className="wall-gap"><span>{SKY[lang].gap(day(addDays(m[0].date, 1), m[0].date.slice(0, 4) !== after.slice(0, 4)), day(addDays(after, -1)))}</span></p>}
        <h2><span>{dateText(m[0].date, lang, { month: 'long', year: 'numeric' })}</span><small>{COPY[lang].archive.count(m.length)}</small></h2>
        <ol className="wall">{m.map((e, k) => { const lead = whole && !i && !k; return <li key={e.slug} data-lead={lead || undefined} style={{ ['--vt' as string]: `s-${e.slug}` }}><Sheet entry={e} lang={lang} lead={lead} /></li> })}</ol>
      </section>
    )
  })
}
