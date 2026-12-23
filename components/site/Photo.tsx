import { COPY, type Lang } from '@/lib/copy'
import { PHOTOS, type PhotoKey } from '@/lib/photos'

/** A news photograph. Its size is known before the file arrives, so nothing on the page moves. `credit` prints what it shows and who took it. */
export default function Photo({ photo, lang, sizes, credit, first, className }: { photo: PhotoKey; lang: Lang; sizes: string; credit?: boolean; first?: boolean; className?: string }) {
  const p = PHOTOS[photo], t = COPY[lang].photo
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={credit ? undefined : className} src={`/photos/${photo}.webp`} srcSet={`/photos/${photo}-s.webp 720w, /photos/${photo}.webp 1600w`} sizes={sizes} alt={credit ? p[lang] : ''} width={1600} height={1067} loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : undefined} decoding="async" />
  )
  if (!credit) return img
  return (
    <figure className={className}>
      {img}
      <figcaption>{p[lang]}{t.stop} <span>{t.by}<a href={p.page} rel="noopener">{p.who}</a>, {p.license}</span></figcaption>
    </figure>
  )
}
