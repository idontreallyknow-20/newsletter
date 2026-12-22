'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Glide from '../kit/Glide'
import Hold from '../kit/Hold'
import Menu from '../kit/Menu'
import Progress from '../kit/Progress'
import Switch from '../kit/Switch'
import type { OpenedDraft } from '@/app/api/drafts/day/route'
import * as copies from '@/lib/copies'
import type { Copy, Text } from '@/lib/copies'
import { buildEmailHtml } from '@/lib/email-template'
import { markdownToHtml } from '@/lib/markdown'
import { getIssueDate, torontoHour } from '@/lib/schedule'
import type { Draft } from '@/lib/schema'
import { ask, AskError, longDay, readers, stamp, why } from './ask'
import Mail from './Mail'
import { say } from './Say'

/** What is on screen, and which saved version it was typed on. */
interface Page extends Text { id: number | null; date: string | null; base: string | null }
interface Clash { code: string; error: string; next: string | null; there?: { id: number; subject: string | null; writtenBy: string | null; updatedAt: string } }
type Saved = Draft & { unskipped?: boolean; previewTo?: string; previewError?: string }

const EMPTY: Text = { subject: '', previewText: '', body: '', writtenBy: 'owner' }
type Tool = { label: string; name: string; before: string; after?: string; fill: string }
const TOOLS: Tool[] = [
  { label: 'Bold', name: 'Bold', before: '**', after: '**', fill: 'bold words' },
  { label: 'Italic', name: 'Italic', before: '*', after: '*', fill: 'italic words' },
  { label: 'Heading', name: 'Heading', before: '## ', fill: 'Heading' },
  { label: 'List', name: 'List item', before: '- ', fill: 'item' },
  { label: 'Link', name: 'Link', before: '[', after: '](https://)', fill: 'words' },
]
const words = (s: string, zh: boolean) => zh ? (s.match(/[\u4e00-\u9fff]/g) ?? []).length : s.trim() ? s.trim().split(/\s+/).length : 0
const author = (v: string | null): Text['writtenBy'] => v === 'owner' || v === 'ai' ? v : null
const textOf = (d: Draft | null): Text => d ? { subject: d.subject ?? '', previewText: d.previewText ?? '', body: d.bodyMarkdown ?? '', writtenBy: d.bodyMarkdown ? author(d.writtenBy) : 'owner' } : EMPTY
const iso = (d: Date | string | null | undefined) => d ? new Date(d).toISOString() : null
const dayName = (date: string, today: string) => date === today ? longDay(date).replace(/^[^,]+/, 'Today') : longDay(date)

export default function Write({ language, draft, date: asked, own = false }: { language: 'en' | 'zh'; draft?: number; date?: string; own?: boolean }) {
  const zh = language === 'zh', router = useRouter()
  const [t, setT] = useState<Page>({ ...EMPTY, id: null, date: null, base: null }), now = useRef(t)
  const [info, setInfo] = useState<OpenedDraft | null>(null), [failed, setFailed] = useState<{ text: string; gone: boolean } | null>(null)
  const [dirty, setDirty] = useState(false), [lost, setLost] = useState(false)
  /** 'back': unsaved words were put on screen. 'aside': they wait while you look at the saved ones. */
  const [bar, setBar] = useState<{ kind: 'back' | 'aside'; at: string } | null>(null)
  const [other, setOther] = useState<Copy | null>(null), [clash, setClash] = useState<Clash | null>(null)
  const [view, setView] = useState<'write' | 'read'>('write'), [saving, setSaving] = useState<'idle' | 'busy' | 'done'>('idle'), [testing, setTesting] = useState<'idle' | 'busy' | 'done'>('idle')
  const [list, setList] = useState<Pick<Draft, 'id' | 'subject' | 'language' | 'issueDate' | 'updatedAt' | 'usedAt'>[]>([])
  const [daily, setDaily] = useState(true), [weekly, setWeekly] = useState(false), [count, setCount] = useState<number | null>(null), [sending, setSending] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null), dialog = useRef<HTMLDialogElement>(null), clashBox = useRef<HTMLDialogElement>(null), running = useRef(false)
  const loaded = !!info

  /** Every change goes through here, so a save always takes the newest words, not the ones from the last paint. */
  const show = useCallback((next: Page) => { now.current = next; setT(next) }, [])
  const copyOf = (p: Page): Copy => ({ ...p, at: new Date().toISOString() })
  const change = (next: Partial<Page>) => {
    const page = { ...now.current, ...next }
    show(page); setDirty(true)
    try { copies.keep(localStorage, copies.keyFor(language, page), copyOf(page)); setLost(false) } catch { setLost(true) }
  }

  const open = useCallback(async (): Promise<OpenedDraft> => ask<OpenedDraft>(`/api/drafts/day?language=${language}${draft ? `&draft=${draft}` : asked ? `&date=${asked}` : ''}`), [language, draft, asked])
  const load = useCallback(async () => {
    try {
      const o = await open(), d = o.draft
      let page: Page = { ...(own && d?.writtenBy === 'ai' ? EMPTY : textOf(d)), id: d?.id ?? null, date: o.date, base: iso(d?.updatedAt) }
      const key = copies.keyFor(language, page)
      try {
        copies.adopt(localStorage, language)
        // The copy keeps its own id and base: if another device saved since, the save asks instead of writing over it.
        // A phone that reloads the tab, or a sign-in that ran out, must not lose the text.
        const copy = copies.read(localStorage, key)
        if (copy && copies.sameWords(copy, textOf(d))) copies.drop(localStorage, key)
        else if (copy) { page = { ...page, ...copy, date: page.date }; setDirty(true); setBar({ kind: 'back', at: copy.at }) }
        if (!copy) { const [first] = copies.aside(localStorage, key); if (first) setBar({ kind: 'aside', at: first.at }) }
        setOther(copies.others(localStorage, language, key)[0]?.copy ?? null)
      } catch { /* private window: nothing was kept */ }
      show(page); setInfo(o); setFailed(null)
    } catch (err) { setFailed({ text: why(err), gone: err instanceof AskError && err.status === 404 }) }
  }, [open, own, language, show])
  useEffect(() => {
    load()
    ask<typeof list>('/api/drafts').then(rows => setList(rows.filter(r => r.language === language))).catch(() => {})
  }, [load, language])

  // The copy on this device covers a closed tab. Only when the browser refuses to keep one is a warning worth it.
  useEffect(() => {
    if (!dirty || !lost) return
    const leave = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [dirty, lost])

  const save = useCallback(async (o: { replace?: boolean; quiet?: boolean; as?: Partial<Page> } = {}): Promise<{ id: number; base: string } | null> => {
    if (running.current) return null
    running.current = true; setSaving('busy')
    const before = copies.keyFor(language, now.current)
    if (o.as) show({ ...now.current, ...o.as })
    const sent = now.current
    try {
      const row = await ask<Saved>('/api/drafts', { id: sent.id, base: sent.base, subject: sent.subject, previewText: sent.previewText, bodyMarkdown: sent.body, language, issueDate: sent.date, writtenBy: sent.writtenBy ?? undefined, replace: o.replace, preview: o.quiet ? false : undefined })
      const page = { ...now.current, id: row.id, date: row.issueDate, base: iso(row.updatedAt) }, same = copies.sameWords(sent, page), key = copies.keyFor(language, page)
      show(page); setDirty(!same); setClash(null); clashBox.current?.close()
      // Typed while it was saving: those words are not saved yet, so their copy stays.
      try { if (before !== key || same) copies.drop(localStorage, before); if (same) copies.drop(localStorage, key); else copies.keep(localStorage, key, copyOf(page)) } catch { /* private window */ }
      if (same) setBar(b => b?.kind === 'back' ? null : b)
      window.history.replaceState(null, '', `/compose/${language}?${row.issueDate ? `date=${row.issueDate}` : `draft=${row.id}`}`)
      setSaving('done'); setTimeout(() => setSaving('idle'), 2200)
      ask<OpenedDraft>(`/api/drafts/day?language=${language}&draft=${row.id}`).then(setInfo).catch(() => {})
      if (!o.quiet) {
        const back = row.unskipped ? `${longDay(row.issueDate!)} was stopped. Saving yours put it back on.` : ''
        if (row.previewError) say(`Saved, but your preview couldn’t be sent, so it won’t go out on its own. Send now still works. ${row.previewError}`, true)
        else if (back || row.previewTo) say([back, row.previewTo && `Preview sent to ${row.previewTo}.`].filter(Boolean).join(' '))
      }
      return { id: row.id, base: iso(row.updatedAt)! }
    } catch (err) {
      setSaving('idle')
      if (o.as) { change({}); if (copies.keyFor(language, now.current) !== before) try { copies.drop(localStorage, before) } catch { /* private window */ } }
      const data = err instanceof AskError ? err.data as unknown as Clash : null
      if (data?.code === 'gone') { change({ id: null, base: null, date: now.current.date }); say('That draft was deleted somewhere else. Press Save again to keep this as a new one.', true) }
      else if (data?.code) { setClash(data); clashBox.current?.showModal() }
      else say(`Not saved. ${why(err)}`, true)
      return null
    } finally { running.current = false }
  }, [language, show]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (loaded && !copies.blank(now.current)) save() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [save, loaded])

  /** Show the saved version. What is on screen waits, and can be brought back. */
  function lookAtSaved(d: Draft | null) {
    const key = copies.keyFor(language, now.current), mine = copyOf(now.current)
    try { copies.setAside(localStorage, key, mine); copies.drop(localStorage, key) } catch { say('This browser can’t keep your words while you look, so nothing was changed.', true); return }
    show({ ...textOf(d), id: d?.id ?? null, date: now.current.date, base: iso(d?.updatedAt) }); setDirty(false); setBar({ kind: 'aside', at: mine.at })
  }
  function bringBack() {
    const key = copies.keyFor(language, now.current)
    const mine = copies.takeAside(localStorage, key)
    if (!mine) { setBar(null); return }
    if (dirty) copies.setAside(localStorage, key, copyOf(now.current))
    change({ ...mine, date: now.current.date }); setBar(dirty ? { kind: 'aside', at: new Date().toISOString() } : { kind: 'back', at: mine.at })
  }
  function throwAway() {
    const key = copies.keyFor(language, now.current)
    copies.takeAside(localStorage, key)
    const [next] = copies.aside(localStorage, key)
    setBar(next ? { kind: 'aside', at: next.at } : null)
  }

  function pickDay(value: string) {
    const date = value || null
    // Nothing typed yet: open that day, which may already have one.
    if (!dirty) { router.push(`/compose/${language}?date=${date ?? 'none'}`); return }
    const from = copies.keyFor(language, now.current), to = copies.keyFor(language, { ...now.current, date })
    try { const there = copies.read(localStorage, to); if (there) copies.setAside(localStorage, to, there); copies.drop(localStorage, from) } catch { /* private window */ }
    change({ date })
  }
  const keepFor = (date: string | null) => save({ as: { id: null, base: null, date } })
  async function openTheirs() {
    clashBox.current?.close()
    try { const o = await ask<OpenedDraft>(`/api/drafts/day?language=${language}&draft=${clash!.there!.id}`); lookAtSaved(o.draft); setInfo(o); setClash(null) } catch (err) { say(why(err), true) }
  }

  const html = useMemo(() => t.body ? buildEmailHtml({ newsletterName: 'Daily Brief', subject: t.subject, issueDate: t.date ?? getIssueDate(), language, bodyHtml: markdownToHtml(t.body), previewText: t.previewText || undefined, writtenBy: t.writtenBy, writtenByZh: t.writtenBy, unsubscribeUrl: '#', preferencesUrl: '#' }) : '', [t, language])
  const n = words(t.body, zh), ready = !!t.subject.trim() && !!t.body.trim()

  async function test() {
    setTesting('busy')
    try {
      const r = await ask<{ sentTo: string; warning?: string }>('/api/send-test', { subject: t.subject, previewText: t.previewText, bodyMarkdown: t.body, language, writtenBy: t.writtenBy })
      setTesting('done'); setTimeout(() => setTesting('idle'), 2200); say(r.warning ?? `Test sent to ${r.sentTo}`, !!r.warning)
    } catch (err) { setTesting('idle'); say(why(err), true) }
  }

  function put(tool: Tool) {
    const el = area.current
    if (!el) return
    const { selectionStart: a, selectionEnd: b } = el, line = !tool.after
    const from = line ? el.value.lastIndexOf('\n', a - 1) + 1 : a // headings and lists belong to the whole line
    const picked = el.value.slice(from, b) || tool.fill
    el.focus(); el.setSelectionRange(from, b)
    // insertText keeps the browser's own undo working.
    const text = tool.before + picked + (tool.after ?? '')
    if (!document.execCommand('insertText', false, text)) el.setRangeText(text, from, b, 'end')
    change({ body: el.value })
    el.setSelectionRange(from + tool.before.length, from + tool.before.length + picked.length)
  }

  const today = info?.today ?? getIssueDate(), isToday = !!t.date && t.date === today, sent = t.date === info?.date ? info?.sent : null
  const frequencies = [...(daily ? ['daily'] : []), ...(weekly ? ['weekly'] : [])], who = frequencies.join(',')
  useEffect(() => {
    if (!who && !isToday) { setCount(0); return }
    let on = true
    setCount(null)
    ask<{ readers: number }>(isToday ? '/api/send?date=today' : `/api/send?languages=${language}&frequencies=${who}`).then(r => { if (on) setCount(r.readers) }).catch(() => {})
    return () => { on = false }
  }, [who, language, isToday])

  /** Save, then send what was saved. If the save is refused, nothing is sent. */
  async function send() {
    setSending(true)
    try {
      const saved = dirty || !t.id || !t.base ? await save({ quiet: true }) : { id: t.id, base: t.base }
      dialog.current?.close()
      if (!saved) return
      const r = await ask<{ sent: number; alreadySent?: boolean; errors: number }>('/api/send', { draftId: saved.id, base: saved.base, ...(isToday ? {} : { frequencies, languages: [language] }) })
      say(r.alreadySent ? 'This one already went out today. Nobody got it twice.' : r.errors ? `${readers(r.sent)} have it. ${r.errors} missed it, and Today can send to them.` : `Sent to ${readers(r.sent)}.`, r.errors > 0)
      setInfo(await ask<OpenedDraft>(`/api/drafts/day?language=${language}&draft=${saved.id}`))
    } catch (err) { say(why(err), true) } finally { setSending(false) }
  }

  if (failed) return <><h1 className="desk-h">Write</h1><p className="now-line">{failed.text} {failed.gone ? <Link href={`/compose/${language}`}>Start a new one</Link> : <button type="button" className="link" onClick={load}>Try again</button>}</p></>

  const row = info?.draft, savedDay = !!row?.issueDate && t.id === row.id, next = info?.days.find(d => d !== t.date)
  const choices = info ? Array.from(new Set([...(t.date ? [t.date] : []), ...info.days])).sort() : []
  const note = !info ? '' : sent
    ? `The issue for this day went out ${stamp(sent.sentAt)} to ${readers(sent.readers ?? 0)}. A change here won’t reach them.`
    : !t.date ? row?.usedAt && !dirty ? `This one went out ${stamp(row.usedAt)}.` : 'No date, so it only goes out when you press Send now.'
    : t.date < today ? 'That morning is over. Save this for another day to send it.'
    : row?.skippedAt && savedDay ? t.writtenBy === 'owner' && !zh ? 'You stopped this day. Saving yours puts it back on.' : 'You stopped this day. Put it back on from Today.'
    : zh && !info.english ? 'There’s no English issue for this day yet. The two go out together.'
    : isToday && !info.runsLeft ? 'The last run of the morning is over. Press Send now to get it out today.'
    : !info.auto ? 'Nothing goes out on its own that day, going by your schedule.'
    : savedDay && !dirty ? `This goes out ${isToday ? torontoHour() < 7 ? 'around 7:00 AM today' : 'with the next run this morning' : `around 7:00 AM on ${longDay(t.date)}, after your preview`}.`
    : !isToday ? `Save this and it goes out around 7:00 AM on ${longDay(t.date)}, after your preview.`
    : torontoHour() < 7 ? 'Save this and it goes out around 7:00 AM today.' : 'Save this and the next run this morning sends it, after your preview. Or press Send now.'

  return (
    <>
      <div className="write-top">
        <h1 className="desk-h">{!info ? 'Write' : t.date ? longDay(t.date) : 'No date yet'}</h1>
        <nav className="k-glide write-lang" aria-label="Edition">{(['en', 'zh'] as const).map(l => <Link key={l} href={`/compose/${l}${t.date ? `?date=${t.date}` : '?date=none'}`} aria-current={l === language ? 'page' : undefined} lang={l === 'zh' ? 'zh-CN' : undefined}>{l === 'zh' ? '中文' : 'English'}</Link>)}</nav>
        {list.length > 0 && (
          <Menu label="Open a draft">
            {list.slice(0, 12).map(d => <a key={d.id} href={`/compose/${language}?draft=${d.id}`}>{d.subject || 'No subject'}<span className="when">{d.usedAt ? 'Sent' : d.issueDate ? longDay(d.issueDate) : 'No date'}</span></a>)}
          </Menu>
        )}
      </div>
      {bar && (
        <p className="write-bar" role="status">
          {bar.kind === 'back' ? <>These are words you hadn’t saved{bar.at > '1971' ? `, from ${stamp(bar.at)}` : ''}.{row?.bodyMarkdown && <> <button type="button" className="link" onClick={() => lookAtSaved(row)}>See the saved one</button></>}</>
            : <>Words you hadn’t saved are set aside. <button type="button" className="link" onClick={bringBack}>Bring them back</button> <Hold className="btn--line" holding="Keep holding" onConfirm={throwAway}>Hold to throw them away</Hold></>}
        </p>
      )}
      {other && <p className="write-bar">You also have unsaved words for {other.date ? longDay(other.date) : 'an issue with no date'}. <Link href={`/compose/${language}?${other.date ? `date=${other.date}` : other.id ? `draft=${other.id}` : 'date=none'}`}>Open them</Link></p>}
      <div className="write" data-view={view}>
        <div className="write-view"><Glide label="View" value={view} onChange={setView} options={[{ value: 'write', label: 'Write' }, { value: 'read', label: 'Preview' }]} /></div>
        <div className="write-in" aria-busy={!loaded}>
          {!savedDay && (
            <div className="write-day">
              <label htmlFor="w-day">Goes out</label>
              <select id="w-day" value={t.date ?? ''} disabled={!loaded} onChange={e => pickDay(e.target.value)}>
                {choices.map(d => <option key={d} value={d}>{dayName(d, today)}</option>)}
                <option value="">No date, only when you press Send now</option>
              </select>
            </div>
          )}
          <label className="sr" htmlFor="w-subject">Subject</label>
          <input id="w-subject" className="write-subject" value={t.subject} disabled={!loaded} onChange={e => change({ subject: e.target.value })} placeholder={zh ? '标题' : 'Subject'} lang={zh ? 'zh-CN' : undefined} maxLength={250} />
          <label className="sr" htmlFor="w-preview">Preview line</label>
          <input id="w-preview" value={t.previewText} disabled={!loaded} onChange={e => change({ previewText: e.target.value })} placeholder={zh ? '收件箱里的一句话' : 'The line shown under the subject in an inbox'} lang={zh ? 'zh-CN' : undefined} maxLength={200} />
          {t.writtenBy === null && <p className="write-ask">Who wrote this one? It’s from before the site kept track, and readers see “AI” until you say.</p>}
          <Glide<'owner' | 'ai' | ''> key={t.writtenBy === null ? 'asking' : 'said'} label="Who wrote it" value={t.writtenBy ?? ''} onChange={v => { if (v) change({ writtenBy: v }) }} options={[{ value: 'owner', label: zh ? 'I wrote the Chinese' : 'I wrote this' }, { value: 'ai', label: zh ? 'AI translated it' : 'AI drafted this' }]} />
          <div className="write-tools" role="toolbar" aria-label="Formatting">{TOOLS.map(x => <button key={x.label} type="button" title={x.name} disabled={!loaded} onPointerDown={e => e.preventDefault()} onClick={() => put(x)}>{x.label}</button>)}</div>
          <label className="sr" htmlFor="w-body">The issue, in Markdown</label>
          <textarea id="w-body" ref={area} value={t.body} disabled={!loaded} onChange={e => change({ body: e.target.value })} placeholder={zh ? '正文' : 'Start with the news, then what it means.'} lang={zh ? 'zh-CN' : undefined} />
        </div>
        <div className="write-read">{html ? <Mail html={html} title="What readers will get" /> : <p className="empty">The email appears here as you write.</p>}</div>
      </div>
      <div className="write-end">
        <p>{n.toLocaleString('en-CA')} {zh ? 'characters' : n === 1 ? 'word' : 'words'}{n > 0 && `, ${Math.max(1, Math.round(n / (zh ? 350 : 220)))} min`}{dirty ? lost ? '. Not saved, and this browser can’t keep a copy' : '. Not saved, kept on this device' : t.id && row?.bodyMarkdown ? '. Saved' : ''}</p>
        <Progress type="button" state={saving} busy="Saving" done="Saved" disabled={!loaded || copies.blank(t)} onClick={() => save()}>Save</Progress>
        <Progress type="button" state={testing} busy="Sending" done="Sent" disabled={!ready} onClick={test}>Send a test</Progress>
        {/* A later day's draft goes out by itself. Today's can be sent by hand, and the morning job then sees it's done. */}
        {(!t.date || (isToday && !zh)) && !sent && <button type="button" className="btn btn--sun" disabled={!loaded || !ready || saving === 'busy'} onClick={() => dialog.current?.showModal()}>Send now</button>}
      </div>
      {note && <p className="when write-note">{note}{(sent || (savedDay && !dirty)) && next ? <> <Link href={`/compose/${language}?date=${next}`}>Write {longDay(next)}</Link></> : null}</p>}
      {!zh && info?.chinese === 'stale' && t.date && <p className="when write-note">This day’s Chinese edition is for another story, so Chinese readers get this one in English unless you <Link href={`/compose/zh?date=${t.date}`}>write it</Link>.</p>}

      <dialog ref={dialog} className="ask" aria-labelledby="ask-h" onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
        <div>
          <h2 id="ask-h">Send this now?</h2>
          <p className="last-subject">{t.subject}</p>
          {!isToday && <div className="ask-who"><Switch label="Daily readers" checked={daily} onChange={setDaily} /><Switch label="Weekly readers" checked={weekly} onChange={setWeekly} /></div>}
          <p>{count === null ? 'Counting readers' : count === 0 ? 'Nobody matches that.' : isToday ? `Today’s issue, to ${readers(count)}. Chinese readers get the Chinese edition if it’s for this story, or this one if not. It can’t be taken back.` : `${readers(count)} of the ${zh ? 'Chinese' : 'English'} edition. It can’t be taken back.`}</p>
          {dirty && <p className="when">It’s saved first, and the saved text is what goes out.</p>}
          <div className="row">
            <Hold disabled={sending || !count} holding="Keep holding to send" onConfirm={send}>{sending ? 'Sending' : `Hold to send to ${count === null ? 'everyone' : readers(count)}`}</Hold>
            <button type="button" className="btn btn--line" onClick={() => dialog.current?.close()}>Not yet</button>
          </div>
        </div>
      </dialog>

      <dialog ref={clashBox} className="ask" aria-labelledby="clash-h" onClose={() => setClash(null)} onClick={e => { if (e.target === clashBox.current) clashBox.current.close() }}>
        {clash && (
          <div>
            <h2 id="clash-h">{clash.code === 'day_sent' ? 'That day’s issue is out' : clash.code === 'day_past' ? 'That morning is over' : clash.code === 'changed' ? 'There’s a newer version' : 'That day already has one'}</h2>
            {clash.there && <p className="last-subject">{clash.there.subject || 'No subject'}</p>}
            <p>{clash.there ? `${clash.there.writtenBy === 'owner' ? 'Written by you' : clash.there.writtenBy === 'ai' ? 'Drafted with AI' : 'From before the site kept track'}, saved ${stamp(clash.there.updatedAt)}. Yours isn’t saved yet, and it’s safe on this screen.` : 'Yours isn’t saved yet. Pick where it goes.'}</p>
            <div className="ask-ways">
              {clash.next && <button type="button" className="btn btn--sun" onClick={() => keepFor(clash.next)}>Save it for {longDay(clash.next)}</button>}
              {clash.there ? <><button type="button" className="btn" onClick={openTheirs}>Look at the other one</button><Hold holding="Keep holding to replace it" onConfirm={() => save({ replace: true })}>Hold to save mine over it</Hold></>
                : <button type="button" className="btn" onClick={() => keepFor(null)}>Save it with no date</button>}
              <button type="button" className="btn btn--line" onClick={() => clashBox.current?.close()}>Go back</button>
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}
