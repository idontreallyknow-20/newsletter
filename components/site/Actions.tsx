'use client'

import { useEffect, useState } from 'react'
import { COPY, type Lang } from '@/lib/copy'
import { kept, keep } from '@/lib/kept'
import Heart from '../kit/Heart'
import Menu from '../kit/Menu'
import Listen from './Listen'

export default function Actions({ lang, slug, title, path }: { lang: Lang; slug: string; title: string; path: string }) {
  const t = COPY[lang].issue
  const [on, setOn] = useState(false), [said, setSaid] = useState(''), [native, setNative] = useState(false)
  useEffect(() => { setOn(kept().includes(slug)); setNative(typeof navigator.share === 'function') }, [slug])
  useEffect(() => { if (!said) return; const x = setTimeout(() => setSaid(''), 2600); return () => clearTimeout(x) }, [said])

  const url = () => new URL(path, window.location.origin).href
  async function copy() {
    try { await navigator.clipboard.writeText(url()) } catch {
      // Older browsers, and pages opened inside another app.
      const a = document.createElement('textarea'); a.value = url(); a.style.cssText = 'position:fixed;opacity:0'
      document.body.append(a); a.select(); document.execCommand('copy'); a.remove()
    }
    setSaid(t.copied)
  }
  return (
    <div className="acts js">
      <Listen lang={lang} />
      <Heart on={on} onChange={v => { setOn(v); keep(slug, v); setSaid(v ? t.keepHint : '') }} label={t.keep} onLabel={t.kept} />
      <Menu label={t.share}>
        <button type="button" onClick={copy}>{said === t.copied ? t.copied : t.copy}</button>
        <a href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`https://www.dailybriefhq.com${path}`)}`}>{t.email}</a>
        <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`https://www.dailybriefhq.com${path}`)}`} target="_blank" rel="noopener noreferrer">LinkedIn</a>
        <a href={`https://x.com/intent/post?url=${encodeURIComponent(`https://www.dailybriefhq.com${path}`)}&text=${encodeURIComponent(title)}`} target="_blank" rel="noopener noreferrer">X</a>
        {native && <button type="button" onClick={() => navigator.share({ title, url: url() }).catch(() => {})}>{t.native}</button>}
      </Menu>
      <span className="acts-say" role="status">{said}</span>
    </div>
  )
}
