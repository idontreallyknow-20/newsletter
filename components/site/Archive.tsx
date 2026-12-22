'use client'

import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { COPY, dateText, type Lang } from '@/lib/copy'
import { kept } from '@/lib/kept'
import Glide from '../kit/Glide'
import Search from '../kit/Search'

export interface Entry { slug: string; href: string; date: string; kind: 'daily' | 'long'; title: string; text: string; lang?: 'en'; terms: string }
type Show = 'all' | 'daily' | 'long' | 'kept'

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f’']/g, '')

export default function Archive({ lang, entries }: { lang: Lang; entries: Entry[] }) {
  const t = COPY[lang].archive
  const [q, setQ] = useState(''), [show, setShow] = useState<Show>('all'), [mine, setMine] = useState<string[]>([])
  const late = useDeferredValue(q)
  useEffect(() => {
    setMine(kept())
    const s = new URLSearchParams(window.location.search).get('q')
    if (s) setQ(s.slice(0, 80))
  }, [])
  const index = useMemo(() => entries.map(e => ({ e, hay: fold(`${e.title} ${e.text} ${e.terms} ${dateText(e.date, lang)} ${e.date}`) })), [entries, lang])
  const words = fold(late).split(/\s+/).filter(Boolean)
  const found = index.filter(({ e, hay }) => (show === 'all' || (show === 'kept' ? mine.includes(e.slug) : e.kind === show)) && words.every(w => hay.includes(w))).map(x => x.e)
  let month = ''
  return (
    <>
      <div className="arch-tools">
        <Search value={q} onChange={setQ} label={t.searchLabel} text={t.search} clear={t.clear} />
        <Glide<Show> label={t.title} value={show} onChange={v => { if (v === 'kept') setMine(kept()); setShow(v) }} options={[{ value: 'all', label: t.all }, { value: 'daily', label: t.daily }, { value: 'long', label: t.long }, { value: 'kept', label: t.kept }]} />
        <p role="status">{t.count(found.length)}</p>
      </div>
      {found.length === 0 ? (
        <div className="arch-none"><p className="arch-none-h">{show === 'kept' && !words.length ? t.kept : t.none}</p><p>{show === 'kept' && !words.length ? t.noneKept : t.noneBody}</p></div>
      ) : (
        <ol className="arch">
          {found.map(e => {
            const m = dateText(e.date, lang, { month: 'long', year: 'numeric' }), fresh = m !== month
            month = m
            return (
              <li key={e.slug} data-kind={e.kind}>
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
