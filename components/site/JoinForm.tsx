'use client'

import { useEffect, useRef, useState } from 'react'
import { isValidEmail, normalizeEmail, suggestEmail } from '@/lib/validate-email'
import { COPY, type Lang } from '@/lib/copy'
import Glide from '../kit/Glide'
import Magnetic from '../kit/Magnetic'
import Progress from '../kit/Progress'
import Switch from '../kit/Switch'

type Freq = 'daily' | 'weekly'
/** Addresses this page has sent. A second time for the same one changes no choices, so the answer doesn't repeat them. */
const sent = new Set<string>()

/** Works as a plain form before the script arrives, or if it never does. */
export default function JoinForm({ lang, id, latest, day }: { lang: Lang; id: string; latest?: { href: string; title: string }; day: number }) {
  const t = COPY[lang].form
  const [email, setEmail] = useState(''), [zh, setZh] = useState(lang === 'zh'), [freq, setFreq] = useState<Freq>('daily')
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle'), [confirm, setConfirm] = useState(false), [first, setFirst] = useState(true)
  const [error, setError] = useState(''), [hint, setHint] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null), after = useRef<HTMLDivElement>(null), warned = useRef(''), pressing = useRef(false), later = useRef(0), again = useRef(false)

  // Something typed before the page woke up is already in the field.
  useEffect(() => { if (input.current?.value) setEmail(input.current.value) }, [])
  useEffect(() => { if (state === 'done') after.current?.focus({ preventScroll: true }); else if (again.current) { again.current = false; input.current?.focus({ preventScroll: true }) } }, [state])

  useEffect(() => {
    const press = (e: MouseEvent) => { pressing.current = e.type === 'mousedown' }
    document.addEventListener('mousedown', press, true); document.addEventListener('mouseup', press, true)
    return () => { document.removeEventListener('mousedown', press, true); document.removeEventListener('mouseup', press, true); clearTimeout(later.current) }
  }, [])

  // On the way out of the box. The question takes a line and moves everything under it, so while something is being pressed it waits until that press has landed.
  function left() {
    const better = email ? suggestEmail(email) : null
    const ask = () => { setHint(better); if (better) warned.current = normalizeEmail(email) }
    if (pressing.current) document.addEventListener('mouseup', () => { later.current = window.setTimeout(ask) }, { once: true, capture: true }); else ask()
  }
  function wrong(message: string, focus = true) { setError(message); setState('idle'); if (focus) input.current?.focus() }

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); clearTimeout(later.current)
    if (state !== 'idle') return
    const clean = normalizeEmail(email)
    if (!email.trim()) return wrong(t.empty)
    if (!isValidEmail(clean)) { setHint(suggestEmail(email)); return wrong(t.bad) }
    // A likely typo is asked about once. Pressing the button again keeps the address as typed.
    const better = suggestEmail(email)
    if (better && warned.current !== clean) { warned.current = clean; setHint(better); setError(''); return }
    const website = new FormData(e.currentTarget).get('website')
    setError(''); setHint(null); setState('busy')
    const wait = new AbortController(), timer = setTimeout(() => wait.abort(), 15_000)
    try {
      const res = await fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: clean, language: zh ? 'zh' : 'en', frequency: freq, website }), signal: wait.signal })
      if (!res.ok) return wrong(res.status === 429 ? t.slow : res.status === 400 ? t.bad : t.fail)
      const data = await res.json().catch(() => ({}))
      if (data?.success !== true) return wrong(t.fail) // a sign-in page from a café network also answers 200
      setConfirm(Boolean(data.confirm)); setFirst(!sent.has(clean)); sent.add(clean); setState('done')
    } catch { wrong(wait.signal.aborted ? t.stall : navigator.onLine === false ? t.offline : t.fail) } finally { clearTimeout(timer) }
  }

  if (state === 'done') {
    return (
      <div ref={after} tabIndex={-1} className="join join--done" role="status">
        <p className="join-ok">{confirm ? t.confirmTitle : t.okTitle}</p>
        <p className="join-typed">{t.typed}{lang === 'zh' ? '' : ' '}<strong>{normalizeEmail(email)}</strong>{lang === 'zh' ? '。' : '. '}<span>{t.wrong}{lang === 'zh' ? '' : ' '}<button type="button" className="link" onClick={() => { again.current = true; setState('idle') }}>{t.change}</button></span></p>
        {!confirm && first && <p className="join-pick">{t.okPick(zh, freq === 'weekly' ? day : null)}</p>}
        <p>{confirm ? t.confirmBody : t.okBody}</p>
        {latest && <p>{t.okLink} <a href={latest.href}>{latest.title}</a></p>}
      </div>
    )
  }
  return (
    <form className="join" method="post" action="/api/subscribe" onSubmit={send} noValidate>
      <div className="join-row">
        <label className="sr" htmlFor={id}>{t.label}</label>
        <input ref={input} id={id} name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required
          value={email} placeholder={t.placeholder} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-say` : undefined}
          onChange={e => { setEmail(e.target.value); if (error) setError(''); if (hint) setHint(null) }} onBlur={left} />
        <Magnetic reach={14} pull={0.08}><Progress type="submit" className="btn--sun" state={state} busy={t.sending} done={t.done}>{t.button}</Progress></Magnetic>
      </div>
      <div id={`${id}-say`} className="join-say" role={error ? 'alert' : 'status'}>
        {error && <p className="field-error">{error}</p>}
        {hint && <p>{t.didYouMean} <button type="button" className="link" onClick={() => { setEmail(hint); setHint(null); setError(''); input.current?.focus() }}>{hint}</button>{lang === 'zh' ? '？' : '?'} {t.orKeep}</p>}
      </div>
      <div className="join-prefs">
        <Glide<Freq> label={t.how} name="frequency" value={freq} onChange={setFreq} options={[{ value: 'daily', label: t.daily }, { value: 'weekly', label: t.weekly }]} />
        {lang === 'en'
          ? <Switch checked={zh} onChange={setZh} label={t.editionShort} lang="zh-CN" name="language" value="zh" />
          : <Switch checked={!zh} onChange={on => setZh(!on)} label="English edition" lang="en" name="language" value="en" />}
      </div>
      <input type="hidden" name="page" value={lang} />
      {/* People never see this. Anything that fills it in is not a person. */}
      <input className="sr" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other" />
      <p className="join-note">{freq === 'weekly' && <>{t.weeklyOn(day)} </>}{t.note[0]}{lang === 'zh' ? '' : ' '}<span>{t.note[1]} <a href={lang === 'zh' ? '/zh/privacy' : '/privacy'}>{t.privacy}</a></span></p>
    </form>
  )
}
