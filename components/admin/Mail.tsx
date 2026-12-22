'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Glide from '../kit/Glide'

/** The email itself, as tall as it is, so there is only one thing to scroll. Its scripts and links are off. */
export default function Mail({ html, title, sizes = true }: { html: string; title: string; sizes?: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(700), [size, setSize] = useState<'phone' | 'computer'>('phone')
  const fit = useCallback(() => { const h = frame.current?.contentDocument?.body?.scrollHeight; if (h) setHeight(Math.min(h + 16, 12000)) }, [])
  useEffect(() => {
    if (!frame.current) return
    const seen = new ResizeObserver(fit)
    seen.observe(frame.current)
    return () => seen.disconnect()
  }, [fit])
  return (
    <div className="mail" data-size={sizes ? size : undefined}>
      {sizes && <div className="mail-size"><Glide label="Screen size" value={size} onChange={setSize} options={[{ value: 'phone', label: 'Phone' }, { value: 'computer', label: 'Computer' }]} /></div>}
      {/* Same origin so its height can be read. Without allow-scripts nothing in it can run. */}
      <iframe ref={frame} srcDoc={html} title={title} sandbox="allow-same-origin" style={{ height }} onLoad={fit} />
    </div>
  )
}
