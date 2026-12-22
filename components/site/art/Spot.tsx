import type { CSSProperties } from 'react'
import type { Cover } from '@/lib/covers'
import { SPOTS, STAMP } from './spots'

/** One moment between the sections. Its place is kept before the file arrives, and it is whole when nothing moves. */
export default function Spot({ cover, n }: { cover: Cover | 'street'; n: number }) {
  const s = SPOTS[cover][n], [w, h] = s.size, [rw, rh] = s.run ?? s.size, [x0, y0, t0] = s.from ?? [0, 0, 0], [x1, y1, t1] = s.to ?? [0, 0, 0]
  // eslint-disable-next-line @next/next/no-img-element
  const img = (part: string, iw: number, ih: number) => <img src={`/art/${cover}-${n + 1}${part}.svg?${STAMP}`} alt="" width={iw} height={ih} loading="lazy" decoding="async" draggable={false} />
  const loose = s.go && <span className="spot-go">{img('-go', rw, rh)}</span>
  const go = s.clip ? <span className="spot-back" style={{ clipPath: `inset(${s.clip.map((v, i) => `${(v / (i % 2 ? w : h) * 100).toFixed(1)}%`).join(' ')})` }}>{loose}</span> : loose
  return (
    <div className={`spot spot--${s.form}`} aria-hidden="true" data-side={s.side} data-ground={s.ground} data-fades={s.fades} data-over={s.over} data-more={s.more} style={{
      '--w': w, '--h': h, ...(s.more && { '--more': s.more }), '--rw': rw, '--rh': rh, '--x0': `${x0}%`, '--y0': `${y0}%`, '--t0': `${t0}deg`, '--x1': `${x1}%`, '--y1': `${y1}%`, '--t1': `${t1}deg`,
      ...(s.around && { '--o': `${(s.around[0] / rw * 100).toFixed(1)}% ${(s.around[1] / rh * 100).toFixed(1)}%` }), ...(s.edge && { '--edge': s.edge }),
    } as CSSProperties}>
      {s.back && <span className="spot-back">{img('-back', w, h)}</span>}{s.behind && go}{img('', w + (s.more ?? 0), h)}{!s.behind && go}
    </div>
  )
}
