'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import Glide from '../kit/Glide'
import Hold from '../kit/Hold'
import Menu from '../kit/Menu'
import Progress from '../kit/Progress'
import Switch from '../kit/Switch'
import { buildEmailHtml } from '@/lib/email-template'
import { markdownToHtml } from '@/lib/markdown'
import { getIssueDate, sendWindow, torontoHour } from '@/lib/schedule'
import type { Draft } from '@/lib/schema'
import { ask, longDay, readers, why } from './ask'
import Mail from './Mail'
import { say } from './Say'

interface Text { id: number | null; subject: string; previewText: string; body: string; issueDate: string | null; writtenBy: 'owner' | 'ai' }
const EMPTY: Text = { id: null, subject: '', previewText: '', body: '', issueDate: null, writtenBy: 'owner' }
type Tool = { label: string; name: string; before: string; after?: string; fill: string }
const TOOLS: Tool[] = [
  { label: 'Bold', name: 'Bold', before: '**', after: '**', fill: 'bold words' },
  { label: 'Italic', name: 'Italic', before: '*', after: '*', fill: 'italic words' },
  { label: 'Heading', name: 'Heading', before: '## ', fill: 'Heading' },
  { label: 'List', name: 'List item', before: '- ', fill: 'item' },
  { label: 'Link', name: 'Link', before: '[', after: '](https://)', fill: 'words' },
]
const words = (s: string, zh: boolean) => zh ? (s.match(/[\u4e00-\u9fff]/g) ?? []).length : s.trim() ? s.trim().split(/\s+/).length : 0

export default function Write({ language, draft, date }: { language: 'en' | 'zh'; draft?: number; date?: string }) {
  const zh = language === 'zh', kept = `brief-write-${language}`
  const [t, setT] = useState<Text>({ ...EMPTY, issueDate: date ?? null })
  const [loaded, setLoaded] = useState(!draft), [view, setView] = useState<'write' | 'read'>('write'), [failed, setFailed] = useState('')
  const [saving, setSaving] = useState<'idle' | 'busy' | 'done'>('idle'), [testing, setTesting] = useState<'idle' | 'busy' | 'done'>('idle')
  const [dirty, setDirty] = useState(false), [list, setList] = useState<Pick<Draft, 'id' | 'subject' | 'language' | 'issueDate' | 'updatedAt'>[]>([])
  const [daily, setDaily] = useState(true), [weekly, setWeekly] = useState(false), [count, setCount] = useState<number | null>(null), [sending, setSending] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null), dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (draft) {
      ask<Draft>(`/api/drafts/${draft}`).then(d => { setT({ id: d.id, subject: d.subject ?? '', previewText: d.previewText ?? '', body: d.bodyMarkdown ?? '', issueDate: d.issueDate, writtenBy: d.writtenBy === 'owner' ? 'owner' : 'ai' }); setLoaded(true) }).catch(err => setFailed(why(err)))
      return
    }
    // A phone that reloads the tab must not lose the text.
    try { const last = JSON.parse(localStorage.getItem(kept) ?? 'null') as Text | null; if (last && (last.subject || last.body) && (last.issueDate ?? null) === (date ?? null)) { setT({ ...EMPTY, ...last }); setDirty(true); say('Brought back what you hadn’t saved') } } catch { /* nothing kept */ }
    ask<typeof list>('/api/drafts').then(rows => setList(rows.filter(r => r.language === language))).catch(() => {})
  }, [draft, date, kept, language])

  useEffect(() => {
    if (!dirty) return
    try { localStorage.setItem(kept, JSON.stringify(t)) } catch { /* private window */ }
    const leave = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', leave)
    return () => window.removeEventListener('beforeunload', leave)
  }, [t, dirty, kept])

  const change = (next: Partial<Text>) => { setT(old => ({ ...old, ...next })); setDirty(true) }
  const clean = () => { setDirty(false); try { localStorage.removeItem(kept) } catch { /* private window */ } }
  const html = useMemo(() => t.body ? buildEmailHtml({ newsletterName: 'Daily Brief', subject: t.subject, issueDate: t.issueDate ?? getIssueDate(), language, bodyHtml: markdownToHtml(t.body), previewText: t.previewText || undefined, writtenBy: t.writtenBy, writtenByZh: t.writtenBy, unsubscribeUrl: '#', preferencesUrl: '#' }) : '', [t, language])
  const n = words(t.body, zh), ready = !!t.subject.trim() && !!t.body.trim()

  const save = useCallback(async () => {
    setSaving('busy')
    try {
      const row = await ask<Draft>('/api/drafts', { id: t.id, subject: t.subject, previewText: t.previewText, bodyMarkdown: t.body, language, issueDate: t.issueDate, writtenBy: t.writtenBy })
      setT(old => ({ ...old, id: row.id })); setDirty(false); try { localStorage.removeItem(`brief-write-${language}`) } catch { /* private window */ }
      setSaving('done'); setTimeout(() => setSaving('idle'), 2200)
      // Written after the preview job already ran: the 7:00 send still needs you to have had one.
      if (!zh && row.issueDate === getIssueDate() && !row.previewSentAt && !row.skippedAt && sendWindow() !== 'too_late' && row.bodyMarkdown && torontoHour() >= 4) {
        const p = await ask<{ sentTo: string }>('/api/preview', { date: row.issueDate, action: 'email' })
        say(`Preview sent to ${p.sentTo}`)
      }
    } catch (err) { setSaving('idle'); say(`Not saved. ${why(err)}`, true) }
  }, [t, language, zh])

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (saving === 'idle') save() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [save, saving])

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

  const today = !!t.issueDate && t.issueDate === getIssueDate()
  const frequencies = [...(daily ? ['daily'] : []), ...(weekly ? ['weekly'] : [])], who = frequencies.join(',')
  useEffect(() => {
    if (!who && !today) { setCount(0); return }
    let on = true
    setCount(null)
    ask<{ readers: number }>(today ? '/api/send?date=today' : `/api/send?languages=${language}&frequencies=${who}`).then(r => { if (on) setCount(r.readers) }).catch(() => {})
    return () => { on = false }
  }, [who, language, today])

  async function send() {
    setSending(true)
    try {
      const r = await ask<{ sent: number; alreadySent?: boolean; errors: number }>('/api/send', { subject: t.subject, previewText: t.previewText, bodyMarkdown: t.body, writtenBy: t.writtenBy, ...(today ? { issueDate: t.issueDate } : { frequencies, languages: [language] }) })
      dialog.current?.close(); clean()
      say(r.alreadySent ? 'You already sent this one today. Nobody got it twice.' : r.errors ? `${readers(r.sent)} have it. ${r.errors} missed it, and Today can send to them.` : `Sent to ${readers(r.sent)}.`, r.errors > 0)
    } catch (err) { say(why(err), true) } finally { setSending(false) }
  }

  if (failed) return <><h1 className="desk-h">Write</h1><p className="now-line">{failed} <Link href={`/compose/${language}`}>Start a new one</Link></p></>

  return (
    <>
      <div className="write-top">
        <h1 className="desk-h">{t.issueDate ? longDay(t.issueDate) : 'Write'}</h1>
        <nav className="k-glide write-lang" aria-label="Edition"><Link href={`/compose/en${t.issueDate ? `?date=${t.issueDate}` : ''}`} aria-current={!zh ? 'page' : undefined}>English</Link><Link href={`/compose/zh${t.issueDate ? `?date=${t.issueDate}` : ''}`} aria-current={zh ? 'page' : undefined} lang="zh-CN">中文</Link></nav>
        {!draft && list.length > 0 && (
          <Menu label="Open a draft">
            {list.slice(0, 12).map(d => <a key={d.id} href={`/compose/${language}?draft=${d.id}`}>{d.subject || 'No subject'}{d.issueDate ? <span className="when">{d.issueDate}</span> : null}</a>)}
          </Menu>
        )}
      </div>
      <div className="write" data-view={view}>
        <div className="write-view"><Glide label="View" value={view} onChange={setView} options={[{ value: 'write', label: 'Write' }, { value: 'read', label: 'Preview' }]} /></div>
        <div className="write-in" aria-busy={!loaded}>
          <label className="sr" htmlFor="w-subject">Subject</label>
          <input id="w-subject" className="write-subject" value={t.subject} disabled={!loaded} onChange={e => change({ subject: e.target.value })} placeholder={zh ? '标题' : 'Subject'} lang={zh ? 'zh-CN' : undefined} maxLength={250} />
          <label className="sr" htmlFor="w-preview">Preview line</label>
          <input id="w-preview" value={t.previewText} disabled={!loaded} onChange={e => change({ previewText: e.target.value })} placeholder={zh ? '收件箱里的一句话' : 'The line shown under the subject in an inbox'} lang={zh ? 'zh-CN' : undefined} maxLength={200} />
          <Glide<Text['writtenBy']> label="Who wrote it" value={t.writtenBy} onChange={v => change({ writtenBy: v })} options={[{ value: 'owner', label: zh ? 'I wrote the Chinese' : 'I wrote this' }, { value: 'ai', label: zh ? 'AI translated it' : 'AI drafted this' }]} />
          <div className="write-tools" role="toolbar" aria-label="Formatting">{TOOLS.map(x => <button key={x.label} type="button" title={x.name} onPointerDown={e => e.preventDefault()} onClick={() => put(x)}>{x.label}</button>)}</div>
          <label className="sr" htmlFor="w-body">The issue, in Markdown</label>
          <textarea id="w-body" ref={area} value={t.body} disabled={!loaded} onChange={e => change({ body: e.target.value })} placeholder={zh ? '正文' : 'Start with the news, then what it means.'} lang={zh ? 'zh-CN' : undefined} />
        </div>
        <div className="write-read">{html ? <Mail html={html} title="What readers will get" /> : <p className="empty">The email appears here as you write.</p>}</div>
      </div>
      <div className="write-end">
        <p>{n.toLocaleString('en-CA')} {zh ? 'characters' : n === 1 ? 'word' : 'words'}{n > 0 && `, ${Math.max(1, Math.round(n / (zh ? 350 : 220)))} min`}{dirty ? '. Not saved' : t.id ? '. Saved' : ''}</p>
        <Progress type="button" state={saving} busy="Saving" done="Saved" disabled={!loaded || (!t.subject && !t.body)} onClick={save}>Save</Progress>
        <Progress type="button" state={testing} busy="Sending" done="Sent" disabled={!ready} onClick={test}>Send a test</Progress>
        {/* A later day's draft goes out by itself. Today's can be sent by hand, and the morning job then sees it's done. */}
        {(!t.issueDate || (today && !zh)) && <button type="button" className="btn btn--sun" disabled={!ready} onClick={() => dialog.current?.showModal()}>Send now</button>}
      </div>
      {t.issueDate && <p className="when write-note">{!today ? `Save this and it goes out around 7:00 AM on ${longDay(t.issueDate)}, after your preview.` : torontoHour() < 7 ? 'Save this and it goes out around 7:00 AM today.' : 'The 7:00 send may already have run. Press Send now to get it out.'}</p>}
      <dialog ref={dialog} className="ask" aria-labelledby="ask-h" onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
        <div>
          <h2 id="ask-h">Send this now?</h2>
          <p className="last-subject">{t.subject}</p>
          {!today && <div className="ask-who"><Switch label="Daily readers" checked={daily} onChange={setDaily} /><Switch label="Weekly readers" checked={weekly} onChange={setWeekly} /></div>}
          <p>{count === null ? 'Counting readers' : count === 0 ? 'Nobody matches that.' : today ? `Today’s issue, to ${readers(count)}. The Chinese edition goes with it if you wrote one. It can’t be taken back.` : `${readers(count)} of the ${zh ? 'Chinese' : 'English'} edition. It can’t be taken back.`}</p>
          <div className="row">
            <Hold disabled={sending || !count} holding="Keep holding to send" onConfirm={send}>{sending ? 'Sending' : `Hold to send to ${count === null ? 'everyone' : readers(count)}`}</Hold>
            <button type="button" className="btn btn--line" onClick={() => dialog.current?.close()}>Not yet</button>
          </div>
        </div>
      </dialog>
    </>
  )
}
