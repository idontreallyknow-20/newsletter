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
import { ask, AskError, longDay, LOST, outcome, type Outcome, readers, stamp, unsure, why } from './ask'
import Mail from './Mail'
import { say } from './Say'

/** What is on screen, and which saved version it was typed on. */
interface Page extends Text { id: number | null; date: string | null; base: string | null }
type Before = NonNullable<OpenedDraft['before']>
interface Clash { code: string; error: string; next: string | null; before?: Before; there?: { id: number; subject: string | null; writtenBy: string | null; updatedAt: string } }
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
/** What this edition says now: on the site once the day's issue is out, and in the draft before that. */
const textIn = ({ site, draft }: OpenedDraft): Text => site?.bodyMarkdown ? { subject: site.subject ?? '', previewText: site.previewText ?? '', body: site.bodyMarkdown, writtenBy: author(site.writtenBy) } : textOf(draft)
const iso = (d: Date | string | null | undefined) => d ? new Date(d).toISOString() : null
const sentTo = (b: Before) => `went out ${stamp(b.at)}${b.readers === null ? '' : ` to ${readers(b.readers)}`}`
const dayName = (date: string, today: string) => date === today ? longDay(date).replace(/^[^,]+/, 'Today') : longDay(date)

export default function Write({ language, draft, date: asked, own = false }: { language: 'en' | 'zh'; draft?: number; date?: string; own?: boolean }) {
  const zh = language === 'zh', router = useRouter()
  const [t, setT] = useState<Page>({ ...EMPTY, id: null, date: null, base: null }), now = useRef(t)
  const [info, setInfo] = useState<OpenedDraft | null>(null), [failed, setFailed] = useState<{ text: string; gone: boolean } | null>(null)
  const [dirty, setDirty] = useState(false), [lost, setLost] = useState(false)
  /** 'back': unsaved words were put on screen. 'aside': they wait while you look at the saved ones. */
  const [bar, setBar] = useState<{ kind: 'back' | 'aside'; at: string } | null>(null)
  const [other, setOther] = useState<Copy | null>(null), [twin, setTwin] = useState(false), [clash, setClash] = useState<Clash | null>(null)
  const [view, setView] = useState<'write' | 'read'>('write'), [about, setAbout] = useState(false), [saving, setSaving] = useState<'idle' | 'busy' | 'done'>('idle'), [testing, setTesting] = useState<'idle' | 'busy' | 'done'>('idle'), [fixing, setFixing] = useState<'idle' | 'busy' | 'done'>('idle')
  const [list, setList] = useState<Pick<Draft, 'id' | 'subject' | 'language' | 'issueDate' | 'updatedAt' | 'usedAt'>[]>([])
  const [daily, setDaily] = useState(true), [weekly, setWeekly] = useState(false), [count, setCount] = useState<number | null>(null), [sending, setSending] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null), tab = useRef(''), dialog = useRef<HTMLDialogElement>(null), clashBox = useRef<HTMLDialogElement>(null), running = useRef(false)
  /** The send the owner was told about before giving this draft a day. */
  const told = useRef<string>(undefined)
  const loaded = !!info

  /** Every change goes through here, so a save always takes the newest words, not the ones from the last paint. */
  const show = useCallback((next: Page) => { now.current = next; setT(next) }, [])
  /** Where this tab keeps the words of a page. */
  const keyOf = useCallback((p: Pick<Page, 'id' | 'date'>) => copies.keyFor(language, p, tab.current), [language])
  const copyOf = (p: Page): Copy => ({ ...p, at: new Date().toISOString() })
  /** False when the browser would not keep a copy. */
  const change = (next: Partial<Page>): boolean => {
    const page = { ...now.current, ...next }
    show(page); setDirty(true)
    try { copies.keep(localStorage, keyOf(page), copyOf(page)); setLost(false); return true } catch { setLost(true); return false }
  }

  const open = useCallback(async (): Promise<OpenedDraft> => ask<OpenedDraft>(`/api/drafts/day?language=${language}${draft ? `&draft=${draft}` : asked ? `&date=${asked}` : ''}`), [language, draft, asked])
  const load = useCallback(async () => {
    try {
      const [o, name, tabs] = await Promise.all([open(), copies.thisTab(), copies.openTabs()]), d = o.draft
      tab.current = name
      let page: Page = { ...(own && !o.sent && d?.writtenBy === 'ai' ? EMPTY : textIn(o)), id: d?.id ?? null, date: o.date, base: iso(d?.updatedAt) }
      const key = keyOf(page)
      try {
        copies.adopt(localStorage, language)
        if (d || o.site) copies.saved(localStorage, key, textIn(o))
        // The copy keeps its own id and base: if another device saved since, the save asks instead of writing over it.
        // A phone that reloads the tab, or a sign-in that ran out, must not lose the text.
        const copy = copies.pickUp(localStorage, key, tabs)
        setTwin(copies.elsewhere(localStorage, key).length > 0)
        if (copy) { page = { ...page, ...copy, date: page.date }; setDirty(true); setBar({ kind: 'back', at: copy.at }) }
        if (!copy) { const [first] = copies.aside(localStorage, key); if (first) setBar({ kind: 'aside', at: first.at }) }
        setOther(copies.others(localStorage, language, key)[0]?.copy ?? null)
      } catch { /* private window: nothing was kept */ }
      show(page); setInfo(o); setFailed(null)
    } catch (err) { setFailed({ text: why(err), gone: err instanceof AskError && (err.status === 404 || err.status === 400) }) }
  }, [open, own, language, show, keyOf])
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
    const before = keyOf(now.current)
    if (o.as) show({ ...now.current, ...o.as })
    const sent = now.current
    try {
      const row = await ask<Saved>('/api/drafts', { id: sent.id, base: sent.base, subject: sent.subject, previewText: sent.previewText, bodyMarkdown: sent.body, language, issueDate: sent.date, writtenBy: sent.writtenBy ?? undefined, replace: o.replace, again: told.current, preview: o.quiet ? false : undefined })
      const page = { ...now.current, id: row.id, date: row.issueDate, base: iso(row.updatedAt) }, same = copies.sameWords(sent, page), key = keyOf(page)
      told.current = undefined
      show(page); setDirty(!same); setClash(null); clashBox.current?.close()
      // Typed while it was saving, or in another tab: those words are not saved yet, so their copy stays.
      try {
        copies.saved(localStorage, before, sent); copies.saved(localStorage, key, sent)
        if (!same) { copies.keep(localStorage, key, copyOf(page)); if (before !== key) copies.drop(localStorage, before) }
      } catch { /* private window */ }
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
      if (o.as && change({}) && keyOf(now.current) !== before) copies.drop(localStorage, before)
      const data = err instanceof AskError ? err.data as unknown as Clash : null
      // Its issue went out while this page was open, so what can be done here has changed.
      if (data?.code === 'day_sent' && !info?.sent && info?.date === sent.date) await ask<OpenedDraft>(`/api/drafts/day?language=${language}&date=${sent.date}`).then(o => { if (!o.site?.at) setInfo(o) }, () => {})
      if (data?.code === 'gone') { change({ id: null, base: null, date: now.current.date }); say('That draft was deleted somewhere else. Press Save again to keep this as a new one.', true) }
      else if (data?.code === 'no_text') say(`Not saved. ${why(err)}`, true)
      else if (data?.code) { setClash(data); clashBox.current?.showModal() }
      else say(`Not saved. ${why(err)}`, true)
      return null
    } finally { running.current = false }
  }, [language, show, keyOf, info]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (loaded && !copies.blank(now.current)) save() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [save, loaded])

  /** Show the saved version. What is on screen waits, and can be brought back. */
  function lookAtSaved(o: OpenedDraft) {
    const d = o.draft, key = keyOf(now.current), mine = copyOf(now.current)
    try { copies.setAside(localStorage, key, mine); copies.drop(localStorage, key) } catch { say('This browser can’t keep your words while you look, so nothing was changed.', true); return }
    show({ ...textIn(o), id: d?.id ?? null, date: now.current.date, base: iso(d?.updatedAt) }); setDirty(false); setBar({ kind: 'aside', at: mine.at })
  }
  function bringBack() {
    const key = keyOf(now.current)
    const mine = copies.takeAside(localStorage, key)
    if (!mine) { setBar(null); return }
    if (dirty) copies.setAside(localStorage, key, copyOf(now.current))
    change({ ...mine, date: now.current.date }); setBar(dirty ? { kind: 'aside', at: new Date().toISOString() } : { kind: 'back', at: mine.at })
  }
  function throwAway() {
    const key = keyOf(now.current)
    copies.takeAside(localStorage, key)
    const [next] = copies.aside(localStorage, key)
    setBar(next ? { kind: 'aside', at: next.at } : null)
  }

  function pickDay(value: string) {
    const date = value || null
    // Nothing here to give a day: open that one, which may already have an issue.
    if (!dirty && !((past || !t.date) && t.id && t.body.trim())) { router.push(`/compose/${language}?date=${date ?? 'none'}`); return }
    const from = keyOf(now.current), to = keyOf({ ...now.current, date })
    try { const there = copies.read(localStorage, to); if (there) copies.setAside(localStorage, to, there) } catch { /* private window */ }
    // The draft of a morning that is over stays there, and its words go to the new day.
    const id = date && date === info?.date && row ? { id: row.id, base: iso(row.updatedAt) } : past ? { id: null, base: null } : {}
    if (change({ date, ...id }) && from !== to) copies.drop(localStorage, from)
  }
  const keepFor = (date: string | null) => save({ as: { id: null, base: null, date } })
  async function openTheirs() {
    clashBox.current?.close()
    try { const o = await ask<OpenedDraft>(`/api/drafts/day?language=${language}&draft=${clash!.there!.id}`); lookAtSaved(o); setInfo(o); setClash(null) } catch (err) { say(why(err), true) }
  }

  // The Chinese edition's label names who wrote the English too.
  const englishBy = zh && info?.english ? info.englishBy : t.writtenBy, mail = info?.mail
  const html = useMemo(() => t.body.trim() ? buildEmailHtml({ newsletterName: 'Daily Brief', ...mail, subject: t.subject, issueDate: t.date ?? getIssueDate(), language, bodyHtml: markdownToHtml(t.body, mail?.siteUrl), previewText: t.previewText || undefined, writtenBy: englishBy, writtenByZh: t.writtenBy, unsubscribeUrl: '#', preferencesUrl: '#' }) : '', [t, language, englishBy, mail])
  const n = words(t.body, zh), ready = !!t.subject.trim() && !!t.body.trim()

  async function test() {
    setTesting('busy')
    try {
      const r = await ask<{ sentTo: string; warning?: string }>('/api/send-test', { subject: t.subject, previewText: t.previewText, bodyMarkdown: t.body, language, writtenBy: t.writtenBy, englishBy })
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
  /** Nobody is known to have the day's issue, and this many may. */
  const maybe = sent?.status === 'failed' ? sent.maybe : 0
  /** This edition can be put right on the site, and what is on screen isn't there yet. */
  const site = sent ? info?.site : null, fixable = !!site && (!site.bodyMarkdown || !copies.sameWords(textIn(info!), t))
  /** A morning that is over and had no issue. `whole`: what goes out is a day's issue, both editions, to that day's readers. */
  const past = !!info && !!t.date && t.date < today && !sent, whole = isToday || past
  const before = (!t.date || past) && t.id && info?.draft?.id === t.id ? info.before : null
  const frequencies = [...(daily ? ['daily'] : []), ...(weekly ? ['weekly'] : [])], who = frequencies.join(',')
  useEffect(() => {
    if (!who && !whole) { setCount(0); return }
    let on = true
    setCount(null)
    ask<{ readers: number }>(whole ? `/api/send?date=${t.date}` : `/api/send?languages=${language}&frequencies=${who}`).then(r => { if (on) setCount(r.readers) }).catch(() => {})
    return () => { on = false }
  }, [who, language, whole, t.date])

  /** Save, then send what was saved. If the save is refused, nothing is sent. */
  async function send() {
    setSending(true)
    try {
      const saved = dirty || !t.id || !t.base ? await save({ quiet: true }) : { id: t.id, base: t.base }
      dialog.current?.close()
      if (!saved) return
      const r = await ask<Outcome>('/api/send', { draftId: saved.id, base: saved.base, ...(isToday ? {} : { again: before?.at }), ...(whole ? {} : { frequencies, languages: [language] }) })
      say(r.alreadySent ? 'This one was out already, so nobody was mailed again.' : `${outcome(r)}${r.errors ? ' Sent has the list.' : ''}`, r.errors > 0)
      setInfo(await ask<OpenedDraft>(`/api/drafts/day?language=${language}&draft=${saved.id}`))
    } catch (err) {
      // It may have gone out with nobody here to hear it, so ask the server before anyone presses again.
      const id = now.current.id, o = id ? await ask<OpenedDraft>(`/api/drafts/day?language=${language}&draft=${id}`).catch(() => null) : null
      if (o) setInfo(o)
      const out = o?.before ?? (o?.sent && o.sent.status !== 'failed' && { at: o.sent.sentAt, readers: o.sent.readers, running: o.sent.status === 'sending' })
      if (err instanceof AskError && err.data.code === 'went_out' && o?.before) dialog.current?.showModal()
      else if (!unsure(err)) say(why(err), true)
      else if (out) say(out.running ? 'No answer came back, but it’s going out right now. Give it a minute, then reload this page.' : `No answer came back, but it ${sentTo(out)}. Don’t send it again.`, true)
      else say(o ? why(err) : 'No answer came back, so it may have gone out. Look at Sent before you press again.', true)
    } finally { setSending(false) }
  }

  /** Put the page on the site right. Nobody is mailed, and what readers got stays on record. */
  async function fix() {
    clashBox.current?.close(); setFixing('busy')
    const words = now.current, key = keyOf(words), look = () => ask<OpenedDraft>(`/api/drafts/day?language=${language}&date=${words.date}`)
    const done = (o: OpenedDraft, said: string) => {
      if (copies.sameWords(words, now.current)) { setDirty(false); setBar(b => b?.kind === 'back' ? null : b) }
      try { copies.saved(localStorage, key, words) } catch { /* private window */ }
      setInfo(o); setFixing('done'); setTimeout(() => setFixing('idle'), 2200); say(said)
    }
    try {
      await ask('/api/history/fix', { issueDate: words.date, language, subject: words.subject, previewText: words.previewText, bodyMarkdown: words.body, writtenBy: words.writtenBy ?? undefined, base: info!.site!.at })
      const o = await look()
      done(o, o.sent?.status === 'failed' ? 'Kept for the site. The page comes up once the mail service confirms that the issue is out. Nobody gets mail about it.' : 'Fixed on the site. Nobody gets mail about it.')
    } catch (err) {
      const o = unsure(err) ? await look().catch(() => null) : null
      if (o && textIn(o).body.trim() === words.body.trim() && textIn(o).subject === words.subject) done(o, LOST); else { setFixing('idle'); say(why(err), true) }
    }
  }

  if (failed) return <><h1 className="desk-h">Write</h1><p className="now-line">{failed.text} {failed.gone ? <Link href={`/compose/${language}`}>Start a new one</Link> : <button type="button" className="link" onClick={load}>Try again</button>}</p></>

  const row = info?.draft, savedDay = !!row?.issueDate && t.id === row.id, next = info?.days.find(d => d !== t.date)
  const choices = info ? Array.from(new Set([...(t.date ? [t.date] : []), ...(info.date && !info.sent ? [info.date] : []), ...info.days])).sort() : []
  // "Write your own instead" opens empty. The draft it replaces is still the saved one.
  const fresh = own && !dirty && copies.blank(t) && !!row?.bodyMarkdown
  const at = !t.date ? '' : !isToday ? `around 7:00 AM on ${longDay(t.date)}, after your preview` : torontoHour() < 7 ? 'around 7:00 AM today' : 'with the next run this morning'
  const note = !info ? '' : maybe
    ? `${readers(maybe)} may have this issue already, because the mail service never answered. Anyone who still gets it gets the same text, so a change here won’t reach their mail. “Fix it on the site” puts it on the page, which comes up once the mail service confirms that the issue is out.`
    : sent
    ? `The issue for this day went out ${stamp(sent.sentAt)} to ${readers(sent.readers ?? 0)}. A change here won’t reach them.${!site ? '' : `${site.bodyMarkdown ? ` “Fix it on the site” changes the ${zh ? 'Chinese' : 'English'} page there, for whoever reads it from now on.` : ' It has no Chinese page. “Fix it on the site” puts this one there.'} Nobody gets mail.`}`
    : !t.date ? before ? before.running ? 'This one is going out right now.' : `This one ${sentTo(before)}. A change here won’t reach them, and sending it again mails them a second time.` : 'No date, so it only goes out when you press Send now.'
    : past && before ? before.running ? 'This story is going out right now.' : `This story ${sentTo(before)}, so sending it mails them a second time.`
    : past && !zh && t.body.trim() ? 'This one never went out. Press Send now and it goes out as the issue for that day, or pick another day for it.'
    : t.date < today ? 'That morning is over. Pick another day to send this.'
    : fresh ? `This page is empty, and the AI draft for this day is still the saved one.${info.blocker || !info.auto ? '' : ` It goes out ${at} unless you save yours.`}`
    : info.blocker === 'skipped' && t.date === info.date ? t.writtenBy === 'owner' && !zh ? 'You stopped this day. Saving yours puts it back on.' : 'You stopped this day. Put it back on from Today.'
    : zh && info.blocker === 'ai_off' ? 'AI drafted this day’s English and AI drafts are switched off, so neither edition goes out.'
    : !zh && !info.ai && t.writtenBy === 'ai' ? 'This is marked as an AI draft, and AI drafts are switched off, so it won’t go out. Switch them back on in Schedule, or write your own.'
    : zh && !info.english ? 'There’s no English issue for this day yet. The two go out together.'
    : zh && savedDay && !dirty && info.chinese === 'stale' ? 'This Chinese is for a story the English no longer tells, so it doesn’t go out. Chinese readers get the English unless you change this to match and save it.'
    : !t.body.trim() ? t.subject.trim() ? 'A subject on its own doesn’t go out. Write the text too.' : ''
    : isToday && !info.runsLeft ? 'The last run of the morning is over. Press Send now to get it out today.'
    : !info.auto ? 'Nothing goes out on its own that day, going by your schedule.'
    : savedDay && !dirty ? info.blocker === 'no_preview' ? 'Your preview never reached you, so this is on hold. Email yourself one from Preview, or press Send now.' : `This goes out ${at}.`
    : !isToday ? `Save this and it goes out around 7:00 AM on ${longDay(t.date)}, after your preview.`
    : torontoHour() < 7 ? 'Save this and it goes out around 7:00 AM today.' : 'Save this and the next run this morning sends it, after your preview. Or press Send now.'

  return (
    <>
      <div className="write-top">
        <h1 className="desk-h">{!info ? 'Write' : t.date ? longDay(t.date) : 'No date yet'}</h1>
        {/* On a phone the text needs the room, so the rest waits behind this button. */}
        <button type="button" className="write-more" aria-expanded={about} aria-controls="w-edition w-when w-about" onClick={() => setAbout(!about)}>{t.writtenBy === null ? 'Who wrote it?' : 'More'}<span className="sr">: edition, day, preview line and author</span></button>
        <div id="w-edition" className="write-about" data-open={about || undefined}>
          <nav className="k-glide write-lang" aria-label="Edition">{(['en', 'zh'] as const).map(l => <Link key={l} href={`/compose/${l}${t.date ? `?date=${t.date}` : '?date=none'}`} aria-current={l === language ? 'page' : undefined} lang={l === 'zh' ? 'zh-CN' : undefined}>{l === 'zh' ? '中文' : 'English'}</Link>)}</nav>
          {list.length > 0 && (
            <Menu label="Open a draft">
              {list.slice(0, 12).map(d => <a key={d.id} href={`/compose/${language}?draft=${d.id}`}>{d.subject || 'No subject'}<span className="when">{d.usedAt ? 'Sent' : d.issueDate ? longDay(d.issueDate) : 'No date'}</span></a>)}
            </Menu>
          )}
        </div>
      </div>
      {bar && (
        <p className="write-bar" role="status">
          {bar.kind === 'back' ? <>These are words you hadn’t saved{bar.at > '1971' ? `, from ${stamp(bar.at)}` : ''}.{info && textIn(info).body && <> <button type="button" className="link" onClick={() => lookAtSaved(info)}>See the saved one</button></>}</>
            : <>Words you hadn’t saved are set aside. <button type="button" className="link" onClick={bringBack}>Bring them back</button> <Hold className="btn--line" holding="Keep holding" onConfirm={throwAway}>Hold to throw them away</Hold></>}
        </p>
      )}
      {twin && <p className="write-bar">This issue is open in another tab too, with words that aren’t saved.</p>}
      {other && <p className="write-bar">You also have unsaved words for {other.date ? longDay(other.date) : 'an issue with no date'}. <Link href={`/compose/${language}?${other.date ? `date=${other.date}` : other.id ? `draft=${other.id}` : 'date=none'}`}>Open them</Link></p>}
      <div className="write" data-view={view}>
        <div className="write-view"><Glide label="View" value={view} onChange={setView} options={[{ value: 'write', label: 'Write' }, { value: 'read', label: 'Preview' }]} /></div>
        <div className="write-in" aria-busy={!loaded}>
          {(!savedDay || past) && (
            <div id="w-when" className="write-day write-about" data-open={about || past || undefined}>
              <label htmlFor="w-day">Goes out</label>
              <select id="w-day" value={t.date ?? ''} disabled={!loaded} onChange={e => pickDay(e.target.value)}>
                {choices.map(d => <option key={d} value={d}>{dayName(d, today)}</option>)}
                <option value="">No date, only when you press Send now</option>
              </select>
            </div>
          )}
          <label className="sr" htmlFor="w-subject">Subject</label>
          <input id="w-subject" className="write-subject" value={t.subject} disabled={!loaded} onChange={e => change({ subject: e.target.value })} placeholder={zh ? '标题' : 'Subject'} lang={zh ? 'zh-CN' : undefined} maxLength={250} />
          <div id="w-about" className="write-about" data-open={about || undefined}>
            <label className="sr" htmlFor="w-preview">Preview line</label>
            <input id="w-preview" value={t.previewText} disabled={!loaded} onChange={e => change({ previewText: e.target.value })} placeholder={zh ? '收件箱里的一句话' : 'The line shown under the subject in an inbox'} lang={zh ? 'zh-CN' : undefined} maxLength={200} />
            {t.writtenBy === null && <p className="write-ask">Who wrote this one? It’s from before the site kept track, and readers see “AI” until you say.</p>}
            <Glide<'owner' | 'ai' | ''> key={t.writtenBy === null ? 'asking' : 'said'} label="Who wrote it" value={t.writtenBy ?? ''} onChange={v => { if (v) change({ writtenBy: v }) }} options={[{ value: 'owner', label: zh ? 'I wrote the Chinese' : 'I wrote this' }, { value: 'ai', label: zh ? 'AI translated it' : 'AI drafted this' }]} />
          </div>
          <div className="write-tools" role="toolbar" aria-label="Formatting">{TOOLS.map(x => <button key={x.label} type="button" title={x.name} disabled={!loaded} onPointerDown={e => e.preventDefault()} onClick={() => put(x)}>{x.label}</button>)}</div>
          <label className="sr" htmlFor="w-body">The issue, in Markdown</label>
          <textarea id="w-body" ref={area} value={t.body} disabled={!loaded} onChange={e => change({ body: e.target.value })} placeholder={zh ? '正文' : 'Start with the news, then what it means.'} lang={zh ? 'zh-CN' : undefined} />
        </div>
        <div className="write-read">{html ? <Mail html={html} title="What readers will get" /> : <p className="empty">The email appears here as you write.</p>}</div>
      </div>
      <div className="write-end">
        <p>{n.toLocaleString('en-CA')} {zh ? 'characters' : n === 1 ? 'word' : 'words'}{n > 0 && `, ${Math.max(1, Math.round(n / (zh ? 350 : 220)))} min`}{dirty ? lost ? '. Not saved, and this browser can’t keep a copy' : '. Not saved, kept on this device' : site?.bodyMarkdown && !maybe ? '. On the site' : t.id && row?.bodyMarkdown && !fresh ? '. Saved' : ''}</p>
        <Progress type="button" state={saving} busy="Saving" done="Saved" disabled={!loaded || copies.blank(t)} onClick={() => save()}>Save</Progress>
        <Progress type="button" state={testing} busy="Sending" done="Sent" disabled={!ready} onClick={test}>Send a test</Progress>
        {/* A later day's draft goes out by itself. Today's can be sent by hand, and the morning job then sees it's done. So can one from a morning that was missed. */}
        {site && <Progress type="button" className="btn--sun" state={fixing} busy="Fixing it" done="Fixed" disabled={!ready || !fixable} onClick={fix}>Fix it on the site</Progress>}
        {(!t.date || ((isToday || (past && savedDay)) && !zh)) && (!sent || maybe > 0) && <button type="button" className="btn btn--sun" disabled={!loaded || !ready || saving === 'busy'} onClick={() => dialog.current?.showModal()}>Send now</button>}
      </div>
      {note && <p className="when write-note">{note}{(sent || (savedDay && !dirty)) && next ? <> <Link href={`/compose/${language}?date=${next}`}>Write {longDay(next)}</Link></> : null}</p>}
      {!zh && info?.chinese === 'stale' && t.date && <p className="when write-note">This day’s Chinese edition is for another story, so Chinese readers get this one in English unless you <Link href={`/compose/zh?date=${t.date}`}>write it</Link>.</p>}

      <dialog ref={dialog} className="ask" aria-labelledby="ask-h" onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
        <div>
          <h2 id="ask-h">{before ? 'Send it a second time?' : 'Send this now?'}</h2>
          <p className="last-subject">{t.subject}</p>
          {before && <p className="now-miss">This one already {sentTo(before)}. If you changed the text, they get it a second time.</p>}
          {!whole && <div className="ask-who"><Switch label="Daily readers" checked={daily} onChange={setDaily} /><Switch label="Weekly readers" checked={weekly} onChange={setWeekly} /></div>}
          <p>{count === null ? 'Counting readers' : count === 0 ? 'Nobody matches that.' : whole ? `${isToday ? 'Today’s issue' : `The issue for ${longDay(t.date!)}`}, to ${readers(count)}. Chinese readers get the Chinese edition if it’s for this story, or this one if not. It can’t be taken back.` : `${readers(count)} of the ${zh ? 'Chinese' : 'English'} edition. It can’t be taken back.`}</p>
          {dirty && <p className="when">It’s saved first, and the saved text is what goes out.</p>}
          <div className="row">
            <Hold disabled={sending || !count} holding="Keep holding to send" onConfirm={send}>{sending ? 'Sending' : `Hold to send ${before ? 'it again ' : ''}to ${count === null ? 'everyone' : readers(count)}`}</Hold>
            <button type="button" className="btn btn--line" onClick={() => dialog.current?.close()}>Not yet</button>
          </div>
        </div>
      </dialog>

      <dialog ref={clashBox} className="ask" aria-labelledby="clash-h" onClose={() => setClash(null)} onClick={e => { if (e.target === clashBox.current) clashBox.current.close() }}>
        {clash && (
          <div>
            <h2 id="clash-h">{clash.code === 'day_sent' ? maybe ? 'That day’s issue may be out' : 'That day’s issue is out' : clash.code === 'day_past' ? 'That morning is over' : clash.code === 'went_out' ? 'This one is out already' : clash.code === 'changed' ? 'There’s a newer version' : 'That day already has one'}</h2>
            {clash.there && <p className="last-subject">{clash.there.subject || 'No subject'}</p>}
            <p>{clash.there ? `${clash.there.writtenBy === 'owner' ? 'Written by you' : clash.there.writtenBy === 'ai' ? 'Drafted with AI' : 'From before the site kept track'}, saved ${stamp(clash.there.updatedAt)}. Yours isn’t saved yet, and it’s safe on this screen.` : clash.before && t.date ? `It ${sentTo(clash.before)}. On ${longDay(t.date)} it goes out again, and anyone who has it gets it a second time if you changed the text. It isn’t saved yet.` : `${maybe && clash.code === 'day_sent' ? `${readers(maybe)} may have it already, so a change can’t reach their mail. ` : ''}Yours isn’t saved yet. Pick where it goes.`}</p>
            <div className="ask-ways">
              {clash.there ? <><button type="button" className="btn btn--sun" onClick={openTheirs}>Look at the other one</button><Hold holding="Keep holding to replace it" onConfirm={() => save({ replace: true })}>Hold to save mine over it</Hold></>
                : clash.before ? <Hold holding="Keep holding to save it" onConfirm={() => { told.current = clash.before!.at; save() }}>Hold to send it again that day</Hold>
                : <>{clash.code === 'day_sent' && site && ready && <button type="button" className="btn btn--sun" onClick={fix}>Fix it on the site</button>}{clash.next && <button type="button" className={clash.code === 'day_sent' && site ? 'btn' : 'btn btn--sun'} onClick={() => keepFor(clash.next)}>Save it for {longDay(clash.next)}</button>}<button type="button" className="btn" onClick={() => keepFor(null)}>Save it with no date</button></>}
              <button type="button" className="btn btn--line" onClick={() => clashBox.current?.close()}>Go back</button>
              {clash.there && clash.next ? <p className="when">If yours is a different story, you can <button type="button" className="link" onClick={() => keepFor(clash.next)}>save it for {longDay(clash.next)}</button> instead. Both stay, so if it’s the same one, readers get it twice.</p>
                : clash.code === 'day_sent' && <p className="when">If yours is that issue with a few changes, sending it on another day means readers get it twice.</p>}
            </div>
          </div>
        )}
      </dialog>
    </>
  )
}
