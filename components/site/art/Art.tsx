import type { CSSProperties } from 'react'
import { SCENES, type Cover, type Scene } from '@/lib/covers'
import { PRINT } from './print'

/** One picture: the part that stays and the part that goes. Both are files, so two hundred sheets share twenty drawings. */
export default function Art({ cover, first }: { cover: Cover; first?: boolean }) {
  const s: Scene = SCENES[cover], [x, y, turn] = s.to
  const img = (part: 'still' | 'move', className?: string) => PRINT[cover].includes(part) && (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={className} src={`/art/${cover}-${part}.svg?${PRINT.at}`} alt="" width={240} height={160} loading={first ? 'eager' : 'lazy'} decoding="async" draggable={false} />
  )
  const go = <span className="art-go" data-fades={s.fades}>{img('move')}</span>
  return (
    <span className="art" data-cover={cover} style={{ '--x': x, '--y': y, '--turn': turn, ...(s.around && { '--o': `${(s.around[0] / 2.4).toFixed(1)}% ${(s.around[1] / 1.6).toFixed(1)}%` }) } as CSSProperties}>
      {s.behind && go}{img('still')}{!s.behind && go}
    </span>
  )
}
