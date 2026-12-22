import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ImageResponse } from 'next/og'
import { SCENES, type Cover } from '@/lib/covers'
import { PRINT } from '@/components/site/art/print'

const size = { width: 1200, height: 630 }
/** Its address stays when the picture changes, so nobody keeps a copy for good. */
const headers = { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' }

const file = (name: string) => readFile(path.join(process.cwd(), 'app/share', name))

/** Chinese letters are far too many to ship, so ask for the few this title needs. */
async function chinese(text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(`https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@900&text=${encodeURIComponent(text)}`, { signal: AbortSignal.timeout(4000) }).then(r => r.text())
    const url = /src: url\(([^)]+)\) format\('(?:truetype|opentype)'\)/.exec(css)?.[1]
    return url ? await fetch(url, { signal: AbortSignal.timeout(4000) }).then(r => r.arrayBuffer()) : null
  } catch { return null }
}

const uri = (svg: string | Buffer) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
/** The night in dots, getting lighter toward the roofs, and the roofs. */
const dots = Array.from({ length: 98 }, (_, i) => `<path d="M${(i % 2) * 5 - 5} ${i * 5}H1210" stroke-width="${(1 + (i / 98) ** 1.5 * 5).toFixed(1)}"/>`).join('')
const NIGHT = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><path fill="#101a38" d="M0 0h1200v630H0z"/><g stroke="#e6e8e4" stroke-linecap="round" stroke-dasharray="0 10">${dots}</g></svg>`
const ROOFS = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><path fill="#101a38" d="M0 630V500l38-34 38 34h20v-30h70v36h22v-48l26-10h30l26 10v44h30l44-40 44 40h18v-26h84v30h24l40-38 40 38h20v-50h70v52h26l42-40 42 40h22v-28h80v30h24l40-36 40 36h20v-44h72v46h24l36-32 36 32v122z"/><path fill="#ffcf70" d="M112 484h14v16h-14zM134 484h14v16h-14zM226 474h14v18h-14zM466 494h14v14h-14zM628 474h14v16h-14zM650 474h14v16h-14zM860 500h14v14h-14zM1084 482h14v16h-14z"/></svg>'

/** How wide the headline may be beside the pictures that reach far to the left under it. */
const ROOM: Partial<Record<Cover, number>> = { queue: 396, streetcar: 396, bridge: 396, loaf: 440, ship: 440, factory: 450, island: 460 }
/** How wide a word prints, in parts of its height. A Chinese character is square, and these letters are narrow. */
const wide = (word: string) => [...word].reduce((n, c) => n + (/[\u3000-\uffef]/.test(c) ? 1 : /[\s,.'’:;!|fijlrtI]/.test(c) ? 0.24 : /[A-Zmw%]/.test(c) ? 0.54 : 0.44), 0)
/** The biggest of these sizes at which the headline ends `tall` pixels down, above the roofs. */
export function fit(title: string, width: number, tall: number, sizes: number[], leading: number): number {
  const words = (title.match(/[\u3000-\uffef]|[^\s\u3000-\uffef]+\s*/g) ?? []).map(w => [wide(w.trimEnd()), wide(w)])
  return sizes.find(size => {
    let lines = 1, x = 0
    for (const [ink, step] of words) { if (x && (x + ink) * size > width * 0.98) { lines++; x = 0 } x += step }
    return lines * size * leading <= tall && words.every(([ink]) => ink * size <= width)
  }) ?? sizes.at(-1)!
}

/** An issue's own picture beside its headline. */
async function covered({ title, foot, zh, cover }: { title: string; foot: string; zh: boolean; cover: Cover }) {
  const parts = PRINT[cover].map(p => (p === 'move' && SCENES[cover] && 'fades' in SCENES[cover] ? null : p)).filter(p => p !== null)
  if ('behind' in SCENES[cover]) parts.reverse()
  const [head, han, ...art] = await Promise.all([file('headline.ttf'), zh ? chinese(title + foot) : null, ...parts.map(p => readFile(path.join(process.cwd(), 'public/art', `${cover}-${p}.svg`)))])
  const show = zh && !han ? '' : title, line = zh && !han ? 'dailybriefhq.com' : foot
  const width = ROOM[cover] ?? (zh ? 560 : 540), sizes = zh ? [70, 58, 50] : [92, 80, 70, 62, 54]
  const big = fit(show, width, zh ? 260 : 345, sizes.slice(zh ? Number(show.length > 18) : show.length > 60 ? 2 : Number(show.length > 44)), zh ? 1.22 : 0.94)
  const at = { position: 'absolute' as const, top: 0, left: 0 }
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#101a38', color: '#e6e8e4', fontFamily: zh ? 'Head, Han' : 'Head' }}>
        {/* eslint-disable @next/next/no-img-element */}
        <img src={uri(NIGHT)} alt="" width={1200} height={630} style={at} />
        {art.map((a, i) => <img key={i} src={uri(a)} alt="" width={750} height={500} style={{ position: 'absolute', left: 450, top: 48 }} />)}
        <img src={uri(ROOFS)} alt="" width={1200} height={630} style={at} />
        {/* eslint-enable @next/next/no-img-element */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', height: '100%', padding: '36px 48px 26px' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 46, letterSpacing: '-0.02em', lineHeight: 1 }}>Daily<div style={{ width: 9, height: 9, borderRadius: 99, background: '#f0431e', margin: '0 4px' }} />Brief</div>
            {show && <div style={{ display: 'flex', marginTop: 20, maxWidth: width, fontSize: big, lineHeight: zh ? 1.22 : 0.94, letterSpacing: zh ? 0 : '-0.02em' }}>{show}</div>}
          </div>
          <div style={{ display: 'flex', fontSize: 34, color: '#ffcf70' }}>{line}</div>
        </div>
      </div>
    ),
    { ...size, headers, fonts: [{ name: 'Head', data: head, weight: 800 as const, style: 'normal' as const }, ...(han ? [{ name: 'Han', data: han, weight: 900 as const, style: 'normal' as const }] : [])] },
  )
}

/** The picture shown when a page is shared: the street before sunrise, with the headline in the sky. */
export async function card({ title, foot, zh = false, cover }: { title: string; foot: string; zh?: boolean; cover?: Cover }) {
  if (cover) return covered({ title, foot, zh, cover })
  const [sky, head, han] = await Promise.all([file('sky.png'), file('headline.ttf'), zh ? chinese(title + foot) : null])
  // Without the letters a Chinese title would print as empty boxes, so it is left off.
  const show = zh && !han ? '' : title, line = zh && !han ? 'dailybriefhq.com' : foot
  const big = zh ? (show.length > 20 ? 68 : 82) : show.length > 64 ? 82 : show.length > 40 ? 100 : 122
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#101a38', color: '#e6e8e4', fontFamily: zh ? 'Head, Han' : 'Head' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/png;base64,${sky.toString('base64')}`} alt="" width={1200} height={630} style={{ position: 'absolute', top: 0, left: 0 }} />
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', height: '100%', padding: '40px 56px 22px' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', fontSize: show ? 52 : 250, letterSpacing: '-0.02em', lineHeight: 1 }}>Daily<div style={{ width: show ? 10 : 42, height: show ? 10 : 42, borderRadius: 99, background: '#f0431e', margin: show ? '0 4px' : '0 14px' }} />Brief</div>
            {show && <div style={{ display: 'flex', marginTop: 18, maxWidth: 1080, whiteSpace: 'pre-wrap', fontSize: big, lineHeight: zh ? 1.2 : 0.92, letterSpacing: zh ? 0 : '-0.02em' }}>{show}</div>}
          </div>
          <div style={{ display: 'flex', fontSize: 34, color: '#ffcf70' }}>{line}</div>
        </div>
      </div>
    ),
    { ...size, headers, fonts: [{ name: 'Head', data: head, weight: 800 as const, style: 'normal' as const }, ...(han ? [{ name: 'Han', data: han, weight: 900 as const, style: 'normal' as const }] : [])] },
  )
}
