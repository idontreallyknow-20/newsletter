'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Glide from '../kit/Glide'
import Hold from '../kit/Hold'
import Skeleton from '../kit/Skeleton'
import { buildEmailHtml } from '@/lib/email-template'
import { markdownToHtml } from '@/lib/markdown'
import { getIssueDate } from '@/lib/schedule'
import type { SentEmail } from '@/lib/schema'
import { ask, readers, stamp, why } from './ask'
import Mail from './Mail'
import Missed, { type Got } from './Missed'
import { say } from './Say'

type Row = SentEmail & { maybe?: number }
type Data = { emails: Row[]; total: number; mail: { newsletterName: string; mailingAddress: string; replies: boolean; siteUrl: string } }
const STATUS: Record<string, string> = { sent: 'Sent', partial: 'Some missed it', failed: 'Failed', sending: 'Sending', archived: 'Off the site' }

export default function Sent() {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(''), [more, setMore] = useState(false)
  const [open, setOpen] = useState<Row | null>(null), [got, setGot] = useState<Got | null>(null), [lang, setLang] = useState<'en' | 'zh'>('en')
  const dialog = useRef<HTMLDialogElement>(null)
  const load = useCallback(async () => { try { setData(await ask<Data>('/api/history?limit=50')); setError('') } catch (err) { setError(why(err)) } }, [])
  useEffect(() => { load() }, [load])

  const check = (id: number) => ask<Got>(`/api/deliveries?id=${id}`).then(setGot).catch(() => {})
  function show(e: Row) { setOpen(e); setGot(null); setLang('en'); dialog.current?.showModal(); check(e.id) }
  async function next() {
    setMore(true)
    try { const d = await ask<Data>(`/api/history?limit=50&offset=${data!.emails.length}`); setData(old => ({ ...d, emails: [...old!.emails, ...d.emails] })) } catch (err) { say(why(err), true) } finally { setMore(false) }
  }
  async function archive() {
    try { const r = await ask<{ archived: number }>('/api/history/archive-all', {}); say(`${r.archived} issues are off the site`) } catch (err) { say(why(err), true) }
    load()
  }
  // The stored HTML is only the text of the issue, so the email around it is built again.
  const mail = (language: 'en' | 'zh', subject: string, markdown: string | null) => open && markdown
    ? buildEmailHtml({ newsletterName: 'Daily Brief', ...data?.mail, subject, issueDate: open.issueDate ?? getIssueDate(new Date(open.sentAt)), language, bodyHtml: markdownToHtml(markdown), writtenBy: open.writtenBy, writtenByZh: open.writtenByZh, unsubscribeUrl: '#', preferencesUrl: '#' }) : ''
  const enHtml = mail('en', open?.subject ?? '', open?.bodyMarkdown ?? null) || (open?.bodyHtml ?? ''), zhHtml = mail('zh', open?.subjectZh || open?.subject || '', open?.bodyMarkdownZh ?? null)

  return (
    <>
      <h1 className="desk-h">Sent</h1>
      {error && !data ? <p className="now-line">{error} <button type="button" className="link" onClick={load}>Try again</button></p> : (
        <Skeleton ready={!!data} rows={8} height={64}>
          {data && (data.emails.length === 0 ? <p className="empty">Nothing has gone out yet.</p> : (
            <ul className="sent">
              {data.emails.map(e => (
                <li key={e.id}><button type="button" onClick={() => show(e)}><time>{stamp(e.sentAt)}</time><b>{e.subject}</b><span>{readers(e.recipientCount ?? 0)}</span><em data-status={e.status}>{e.status === 'failed' && e.maybe ? 'No answer' : STATUS[e.status] ?? e.status}</em></button></li>
              ))}
            </ul>
          ))}
          {data && data.emails.length < data.total && <button type="button" className="btn" disabled={more} onClick={next}>{more ? 'Loading' : `Show more (${data.total - data.emails.length} left)`}</button>}
          {data && data.emails.some(e => e.status !== 'archived' && e.status !== 'failed') && (
            <section className="whole">
              <details>
                <summary>Take every issue off the site</summary>
                <div><p>The archive goes empty and old links stop working. Nothing is erased, but there’s no button to bring them back.</p><Hold holding="Keep holding to take them down" onConfirm={archive}>Hold to take them down</Hold></div>
              </details>
            </section>
          )}
        </Skeleton>
      )}
      <dialog ref={dialog} className="ask ask--wide" aria-labelledby="sent-h" onClose={() => setOpen(null)} onClick={e => { if (e.target === dialog.current) dialog.current.close() }}>
        {open && (
          <div>
            <div className="ask-top"><h2 id="sent-h">{open.subject}</h2><button type="button" className="btn btn--line" onClick={() => dialog.current?.close()}>Close</button></div>
            <p className="when">{stamp(open.sentAt)}. {readers(got?.counts.sent || open.recipientCount || 0)} have it.{open.slug && open.issueDate && ['sending', 'sent', 'partial'].includes(open.status) ? <> <a href={`/issues/${open.slug}`}>See it on the site</a> <Link href={`/compose/en?date=${open.issueDate}`}>Fix it there</Link></> : null}</p>
            {got && <Missed got={got} onDone={() => { check(open.id); load() }} />}
            {zhHtml && <Glide label="Edition" value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'zh', label: '中文' }]} />}
            {enHtml || zhHtml ? <Mail html={lang === 'zh' && zhHtml ? zhHtml : enHtml} title={`The email: ${open.subject}`} /> : <p>No copy of this email was kept.</p>}
          </div>
        )}
      </dialog>
    </>
  )
}
